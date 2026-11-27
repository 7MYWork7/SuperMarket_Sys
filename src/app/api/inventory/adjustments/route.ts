import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  requirePermission,
  SAFE_USER_SELECT,
  sanitizeAuditData,
} from "@/lib/rbac";
import { roundMoney, roundQty } from "@/lib/date-utils";
import {
  nextSequence,
  getDateKeySegment,
  formatDailyDocNumber,
} from "@/lib/sequences";
import {
  deductStockBatchesFEFO,
  restoreStockBatch,
} from "@/lib/inventory-batches";
import { checkLowStockNotifications } from "@/lib/notifications";
import { z } from "zod";

const stockAdjustmentSchema = z.object({
  productId: z.string().min(1),
  warehouseId: z.string().min(1),
  type: z.enum(["ADD", "DEDUCT"]).optional(),
  quantity: z.number(),
  reason: z.string().optional(),
  notes: z.string().optional(),
});

// GET all stock adjustments
export async function GET(request: NextRequest) {
  try {
    const { error } = await requirePermission("inventory", "read");
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const productId = searchParams.get("productId");
    const warehouseId = searchParams.get("warehouseId");
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.max(1, parseInt(searchParams.get("limit") || "50", 10));

    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      movementType: "ADJUSTMENT",
    };

    if (productId) where.productId = productId;
    if (warehouseId) where.warehouseId = warehouseId;

    const [adjustments, total] = await Promise.all([
      prisma.stockMovement.findMany({
        where,
        include: {
          product: {
            include: {
              category: true,
              brand: true,
              unit: true,
            },
          },
          warehouse: true,
          user: {
            select: SAFE_USER_SELECT,
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.stockMovement.count({ where }),
    ]);

    return NextResponse.json({
      adjustments,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error("Error fetching stock adjustments:", error);
    return NextResponse.json(
      { error: "فشل في جلب تسويات المخزون" },
      { status: 500 }
    );
  }
}

// POST create stock adjustment
export async function POST(request: NextRequest) {
  try {
    const { session, error } = await requirePermission("inventory", "update");
    if (error) return error;

    const body = await request.json();
    const validatedData = stockAdjustmentSchema.parse(body);

    const signedDelta =
      validatedData.type === "DEDUCT"
        ? -Math.abs(validatedData.quantity)
        : validatedData.type === "ADD"
          ? Math.abs(validatedData.quantity)
          : validatedData.quantity;

    if (signedDelta === 0) {
      return NextResponse.json(
        { error: "الكمية يجب أن لا تساوي صفراً" },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({
        where: { id: validatedData.productId },
      });
      if (!product) {
        throw new Error("المنتج غير موجود");
      }

      let currentQty = 0;
      let newQty = 0;
      let updatedStock;
      const unitCost = Number(product.costPrice || 0);

      if (signedDelta < 0) {
        const deductQty = roundQty(Math.abs(signedDelta));
        const decResult = await tx.stock.updateMany({
          where: {
            productId: validatedData.productId,
            warehouseId: validatedData.warehouseId,
            availableQuantity: { gte: deductQty },
          },
          data: {
            quantity: { decrement: deductQty },
            availableQuantity: { decrement: deductQty },
          },
        });

        if (decResult.count === 0) {
          throw new Error("الكمية الناتجة لا يمكن أن تكون سالبة أو المخزون غير موجود");
        }

        const stockAfter = await tx.stock.findUniqueOrThrow({
          where: {
            productId_warehouseId: {
              productId: validatedData.productId,
              warehouseId: validatedData.warehouseId,
            },
          },
        });

        newQty = Number(stockAfter.quantity);
        currentQty = roundQty(newQty + deductQty);
        const avgCost = Number(stockAfter.avgCost);
        await deductStockBatchesFEFO(tx, stockAfter.id, deductQty);
        updatedStock = await tx.stock.update({
          where: { id: stockAfter.id },
          data: {
            totalValue: roundMoney(Math.max(0, newQty) * avgCost),
          },
        });
      } else {
        const existingStock = await tx.stock.findUnique({
          where: {
            productId_warehouseId: {
              productId: validatedData.productId,
              warehouseId: validatedData.warehouseId,
            },
          },
        });

        if (!existingStock) {
          throw new Error("المخزون غير موجود للمنتج والمستودع المحددين");
        }

        currentQty = Number(existingStock.quantity);
        newQty = roundQty(currentQty + signedDelta);
        const addedValue = roundMoney(signedDelta * unitCost);
        const newTotalValue = roundMoney(
          Number(existingStock.totalValue) + addedValue
        );
        const newAvgCost = newQty > 0 ? roundMoney(newTotalValue / newQty) : 0;

        updatedStock = await tx.stock.update({
          where: { id: existingStock.id },
          data: {
            quantity: newQty,
            availableQuantity: roundQty(
              Number(existingStock.availableQuantity) + signedDelta
            ),
            avgCost: newAvgCost,
            totalValue: newTotalValue,
          },
        });
        await restoreStockBatch(tx, existingStock.id, signedDelta, unitCost);
      }

      const dateKey = getDateKeySegment();
      const seq = await nextSequence(tx, `ADJ-${dateKey}`);
      const referenceId = formatDailyDocNumber("ADJ", seq);

      const movement = await tx.stockMovement.create({
        data: {
          productId: validatedData.productId,
          warehouseId: validatedData.warehouseId,
          movementType: "ADJUSTMENT",
          quantity: signedDelta,
          quantityBefore: currentQty,
          quantityAfter: newQty,
          unitCost,
          totalCost: roundMoney(unitCost * Math.abs(signedDelta)),
          referenceType: "adjustment",
          referenceId,
          notes: validatedData.reason
            ? `سبب: ${validatedData.reason}${validatedData.notes ? ` - ${validatedData.notes}` : ""}`
            : validatedData.notes,
          userId: session.user.id,
        },
        include: {
          product: true,
          warehouse: true,
          user: { select: SAFE_USER_SELECT },
        },
      });

      return { movement, updatedStock };
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "stock_adjustment",
        resourceId: result.movement.id,
        newData: sanitizeAuditData(result),
      },
    });

    if (signedDelta < 0) {
      await checkLowStockNotifications(
        [validatedData.productId],
        validatedData.warehouseId
      );
    }

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }

    if (error instanceof Error && (error.message.includes("المخزون") || error.message.includes("سالبة") || error.message.includes("المنتج"))) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Error creating stock adjustment:", error);
    return NextResponse.json(
      { error: "فشل في تعديل المخزون" },
      { status: 500 }
    );
  }
}

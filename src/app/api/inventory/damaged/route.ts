import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  requirePermission,
  SAFE_USER_SELECT,
  sanitizeAuditData,
} from "@/lib/rbac";
import { roundMoney, roundQty } from "@/lib/date-utils";
import { deductStockBatchesFEFO } from "@/lib/inventory-batches";
import { checkLowStockNotifications } from "@/lib/notifications";
import { z } from "zod";

const damagedSchema = z.object({
  productId: z.string().min(1),
  warehouseId: z.string().min(1),
  quantity: z.number().positive("الكمية يجب أن تكون موجبة"),
  type: z.enum(["DAMAGE", "EXPIRED"]),
  batchId: z.string().optional(),
  reason: z.string().optional(),
  notes: z.string().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const { error } = await requirePermission("inventory", "read");
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.max(1, parseInt(searchParams.get("limit") || "50", 10));
    const type = searchParams.get("type");
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      movementType: type === "EXPIRED" ? "EXPIRED" : "DAMAGE",
    };

    const [items, total] = await Promise.all([
      prisma.stockMovement.findMany({
        where,
        include: {
          product: {
            include: { category: true, unit: true },
          },
          warehouse: true,
          user: { select: SAFE_USER_SELECT },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.stockMovement.count({ where }),
    ]);

    return NextResponse.json({
      items,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error("Error fetching damaged items:", error);
    return NextResponse.json(
      { error: "فشل في جلب المنتجات التالفة" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, error } = await requirePermission("inventory", "update");
    if (error) return error;

    const body = await request.json();
    const validatedData = damagedSchema.parse(body);
    const qty = roundQty(validatedData.quantity);

    const result = await prisma.$transaction(async (tx) => {
      const decResult = await tx.stock.updateMany({
        where: {
          productId: validatedData.productId,
          warehouseId: validatedData.warehouseId,
          availableQuantity: { gte: qty },
        },
        data: {
          quantity: { decrement: qty },
          availableQuantity: { decrement: qty },
        },
      });

      if (decResult.count === 0) {
        const existing = await tx.stock.findUnique({
          where: {
            productId_warehouseId: {
              productId: validatedData.productId,
              warehouseId: validatedData.warehouseId,
            },
          },
        });
        if (!existing) {
          throw new Error("المخزون غير موجود");
        }
        throw new Error(
          `الكمية المتاحة (${Number(existing.availableQuantity)}) غير كافية`
        );
      }

      const stockAfter = await tx.stock.findUniqueOrThrow({
        where: {
          productId_warehouseId: {
            productId: validatedData.productId,
            warehouseId: validatedData.warehouseId,
          },
        },
      });

      const deductedBatches = await deductStockBatchesFEFO(
        tx,
        stockAfter.id,
        qty,
        validatedData.batchId
      );

      const newQty = Number(stockAfter.quantity);
      const currentQty = roundQty(newQty + qty);
      const unitCost = Number(stockAfter.avgCost);

      await tx.stock.update({
        where: { id: stockAfter.id },
        data: {
          totalValue: roundMoney(Math.max(0, newQty) * unitCost),
        },
      });

      const movementType = validatedData.type as "DAMAGE" | "EXPIRED";
      const typeLabel = movementType === "DAMAGE" ? "تلف" : "انتهاء صلاحية";
      const batchSuffix =
        deductedBatches.length > 0
          ? ` - تشغيلة: ${deductedBatches
              .map((b) => b.batchNumber || b.batchId)
              .join(", ")}`
          : "";

      const movement = await tx.stockMovement.create({
        data: {
          productId: validatedData.productId,
          warehouseId: validatedData.warehouseId,
          movementType,
          quantity: -qty,
          quantityBefore: currentQty,
          quantityAfter: newQty,
          unitCost,
          totalCost: roundMoney(unitCost * qty),
          referenceType: movementType.toLowerCase(),
          referenceId: `${movementType === "DAMAGE" ? "DMG" : "EXP"}-${Date.now()}`,
          notes: `${typeLabel}${validatedData.reason ? ` - ${validatedData.reason}` : ""}${validatedData.notes ? ` - ${validatedData.notes}` : ""}${batchSuffix}`,
          userId: session.user.id,
        },
        include: {
          product: true,
          warehouse: true,
          user: { select: SAFE_USER_SELECT },
        },
      });

      return movement;
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "stock_damage",
        resourceId: result.id,
        newData: sanitizeAuditData(result),
      },
    });

    await checkLowStockNotifications(
      [validatedData.productId],
      validatedData.warehouseId
    );

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }
    console.error("Error recording damaged item:", error);
    const msg =
      error instanceof Error ? error.message : "فشل في تسجيل التالف";
    const status =
      msg.includes("غير موجود") || msg.includes("غير كافية") ? 400 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}

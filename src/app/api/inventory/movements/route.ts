import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  requirePermission,
  SAFE_USER_SELECT,
  sanitizeAuditData,
} from "@/lib/rbac";
import {
  parseStartOfDay,
  parseEndOfDay,
  roundMoney,
  roundQty,
} from "@/lib/date-utils";
import { z } from "zod";

const stockAdjustmentSchema = z.object({
  productId: z.string().min(1),
  warehouseId: z.string().min(1),
  quantity: z.number(),
  type: z.enum(["ADJUSTMENT", "DAMAGE", "EXPIRED", "TRANSFER_IN", "TRANSFER_OUT"]),
  notes: z.string().optional(),
});

// POST create stock adjustment movement
export async function POST(request: NextRequest) {
  try {
    const { session, error } = await requirePermission("inventory", "update");
    if (error) return error;

    const body = await request.json();
    const validatedData = stockAdjustmentSchema.parse(body);

    if (validatedData.quantity === 0) {
      return NextResponse.json(
        { error: "الكمية يجب أن لا تساوي صفراً" },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({
        where: { id: validatedData.productId },
      });

      let currentQty = 0;
      let newQty = 0;
      let unitCost = Number(product?.costPrice || 0);

      if (validatedData.quantity < 0) {
        const deductQty = roundQty(Math.abs(validatedData.quantity));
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
        unitCost = Number(stockAfter.avgCost) || unitCost;

        await tx.stock.update({
          where: { id: stockAfter.id },
          data: {
            totalValue: roundMoney(Math.max(0, newQty) * unitCost),
          },
        });
      } else {
        const stock = await tx.stock.findUnique({
          where: {
            productId_warehouseId: {
              productId: validatedData.productId,
              warehouseId: validatedData.warehouseId,
            },
          },
        });

        if (!stock) {
          throw new Error("المخزون غير موجود");
        }

        currentQty = Number(stock.quantity);
        newQty = roundQty(currentQty + validatedData.quantity);
        unitCost = unitCost || Number(stock.avgCost);
        const newTotalValue = roundMoney(
          Number(stock.totalValue) + validatedData.quantity * unitCost
        );
        const newAvgCost = newQty > 0 ? roundMoney(newTotalValue / newQty) : 0;

        await tx.stock.update({
          where: { id: stock.id },
          data: {
            quantity: newQty,
            availableQuantity: roundQty(
              Number(stock.availableQuantity) + validatedData.quantity
            ),
            avgCost: newAvgCost,
            totalValue: newTotalValue,
          },
        });
      }

      const movement = await tx.stockMovement.create({
        data: {
          productId: validatedData.productId,
          warehouseId: validatedData.warehouseId,
          movementType: validatedData.type,
          quantity: validatedData.quantity,
          quantityBefore: currentQty,
          quantityAfter: newQty,
          unitCost,
          totalCost: roundMoney(unitCost * Math.abs(validatedData.quantity)),
          notes: validatedData.notes,
          userId: session.user.id,
        },
        include: {
          product: true,
          warehouse: true,
        },
      });

      return movement;
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "stock_movement",
        resourceId: result.id,
        newData: sanitizeAuditData(result),
      },
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }
    if (error instanceof Error && (error.message.includes("المخزون") || error.message.includes("سالبة"))) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Error creating stock adjustment:", error);
    return NextResponse.json(
      { error: "فشل في تعديل المخزون" },
      { status: 500 }
    );
  }
}

// GET stock movements
export async function GET(request: NextRequest) {
  try {
    const { error } = await requirePermission("inventory", "read");
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const productId = searchParams.get("productId");
    const warehouseId = searchParams.get("warehouseId");
    const type = searchParams.get("type");
    const dateFrom = searchParams.get("dateFrom");
    const dateTo = searchParams.get("dateTo");
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.max(1, parseInt(searchParams.get("limit") || "50", 10));

    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};

    if (productId) where.productId = productId;
    if (warehouseId) where.warehouseId = warehouseId;
    if (type) where.movementType = type;

    if (dateFrom || dateTo) {
      const dateFilter: Record<string, Date> = {};
      if (dateFrom) dateFilter.gte = parseStartOfDay(dateFrom);
      if (dateTo) dateFilter.lte = parseEndOfDay(dateTo);
      where.createdAt = dateFilter;
    }

    const [movements, total] = await Promise.all([
      prisma.stockMovement.findMany({
        where,
        include: {
          product: true,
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
      movements,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error("Error fetching stock movements:", error);
    return NextResponse.json(
      { error: "فشل في جلب حركات المخزون" },
      { status: 500 }
    );
  }
}

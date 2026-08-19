import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const stockAdjustmentSchema = z.object({
  productId: z.string(),
  warehouseId: z.string(),
  quantity: z.number(), // Positive for add, negative for subtract
  reason: z.string().optional(),
  notes: z.string().optional(),
});

// GET all stock adjustments
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const productId = searchParams.get("productId");
    const warehouseId = searchParams.get("warehouseId");
    const page = parseInt(searchParams.get("page") || "1");
    const limit = parseInt(searchParams.get("limit") || "50");

    const skip = (page - 1) * limit;

    const where: any = {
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
            select: {
              id: true,
              fullName: true,
            },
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
        totalPages: Math.ceil(total / limit),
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
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const body = await request.json();
    const validatedData = stockAdjustmentSchema.parse(body);

    const result = await prisma.$transaction(async (tx) => {
      // Get current stock
      const stock = await tx.stock.findUnique({
        where: {
          productId_warehouseId: {
            productId: validatedData.productId,
            warehouseId: validatedData.warehouseId,
          },
        },
      });

      if (!stock) {
        throw new Error("المخزون غير موجود للمنتج والمستودع المحددين");
      }

      const currentQty = Number(stock.quantity);
      const newQty = currentQty + validatedData.quantity;

      if (newQty < 0) {
        throw new Error("الكمية الناتجة لا يمكن أن تكون سالبة");
      }

      // Get product for cost calculation
      const product = await tx.product.findUnique({
        where: { id: validatedData.productId },
      });

      // Update stock
      const updatedStock = await tx.stock.update({
        where: { id: stock.id },
        data: {
          quantity: newQty,
          availableQuantity: Number(stock.availableQuantity) + validatedData.quantity,
          // Recalculate avgCost and totalValue
          avgCost:
            newQty > 0
              ? (Number(stock.avgCost) * currentQty + Number(product?.costPrice || 0)) / newQty
              : 0,
          totalValue:
            newQty *
            (newQty > 0
              ? (Number(stock.avgCost) * currentQty + Number(product?.costPrice || 0)) / newQty
              : 0),
        },
      });

      // Create stock movement
      const movement = await tx.stockMovement.create({
        data: {
          productId: validatedData.productId,
          warehouseId: validatedData.warehouseId,
          movementType: "ADJUSTMENT",
          quantity: validatedData.quantity,
          quantityBefore: currentQty,
          quantityAfter: newQty,
          unitCost: Number(product?.costPrice) || 0,
          totalCost: (Number(product?.costPrice) || 0) * Math.abs(validatedData.quantity),
          referenceType: "adjustment",
          referenceId: `ADJ-${Date.now()}`,
          notes: validatedData.reason
            ? `سبب: ${validatedData.reason}${validatedData.notes ? ` - ${validatedData.notes}` : ""}`
            : validatedData.notes,
          userId: session.user.id,
        },
        include: {
          product: true,
          warehouse: true,
          user: true,
        },
      });

      return { movement, updatedStock };
    });

    // Create audit log
    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "stock_adjustment",
        resourceId: result.movement.id,
        newData: result as any,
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

    console.error("Error creating stock adjustment:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "فشل في تعديل المخزون" },
      { status: 500 }
    );
  }
}

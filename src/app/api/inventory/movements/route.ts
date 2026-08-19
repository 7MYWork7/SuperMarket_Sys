import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const stockAdjustmentSchema = z.object({
  productId: z.string(),
  warehouseId: z.string(),
  quantity: z.number(),
  type: z.enum(["ADJUSTMENT", "DAMAGE", "EXPIRED", "TRANSFER_IN", "TRANSFER_OUT"]),
  notes: z.string().optional(),
});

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
        throw new Error("المخزون غير موجود");
      }

      const currentQty = Number(stock.quantity);
      const newQty = currentQty + validatedData.quantity;

      if (newQty < 0) {
        throw new Error("الكمية الناتجة لا يمكن أن تكون سالبة");
      }

      // Update stock
      const updatedStock = await tx.stock.update({
        where: { id: stock.id },
        data: {
          quantity: newQty,
          availableQuantity: Number(stock.availableQuantity) + validatedData.quantity,
        },
      });

      // Create stock movement
      const movement = await tx.stockMovement.create({
        data: {
          productId: validatedData.productId,
          warehouseId: validatedData.warehouseId,
          movementType: validatedData.type,
          quantity: validatedData.quantity,
          quantityBefore: currentQty,
          quantityAfter: newQty,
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

// GET stock movements
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const productId = searchParams.get("productId");
    const warehouseId = searchParams.get("warehouseId");
    const type = searchParams.get("type");
    const dateFrom = searchParams.get("dateFrom");
    const dateTo = searchParams.get("dateTo");
    const page = parseInt(searchParams.get("page") || "1");
    const limit = parseInt(searchParams.get("limit") || "50");

    const skip = (page - 1) * limit;

    const where: any = {};

    if (productId) where.productId = productId;
    if (warehouseId) where.warehouseId = warehouseId;
    if (type) where.movementType = type;

    if (dateFrom || dateTo) {
      where.createdAt = {};
      if (dateFrom) where.createdAt.gte = new Date(dateFrom);
      if (dateTo) {
        const d = new Date(dateTo);
        d.setHours(23, 59, 59, 999);
        where.createdAt.lte = d;
      }
    }

    const [movements, total] = await Promise.all([
      prisma.stockMovement.findMany({
        where,
        include: {
          product: true,
          warehouse: true,
          user: true,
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
        totalPages: Math.ceil(total / limit),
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

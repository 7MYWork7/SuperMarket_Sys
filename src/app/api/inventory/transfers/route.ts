import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const transferSchema = z.object({
  productId: z.string(),
  fromWarehouseId: z.string(),
  toWarehouseId: z.string(),
  quantity: z.number().positive("الكمية يجب أن تكون موجبة"),
  notes: z.string().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get("page") || "1");
    const limit = parseInt(searchParams.get("limit") || "50");
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      movementType: { in: ["TRANSFER_IN", "TRANSFER_OUT"] },
    };

    const [movements, total] = await Promise.all([
      prisma.stockMovement.findMany({
        where,
        include: {
          product: {
            include: { category: true, unit: true },
          },
          warehouse: true,
          user: { select: { id: true, fullName: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.stockMovement.count({ where }),
    ]);

    return NextResponse.json({
      transfers: movements,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Error fetching transfers:", error);
    return NextResponse.json(
      { error: "فشل في جلب تحويلات المخزون" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const body = await request.json();
    const validatedData = transferSchema.parse(body);

    if (validatedData.fromWarehouseId === validatedData.toWarehouseId) {
      return NextResponse.json(
        { error: "لا يمكن التحويل إلى نفس المستودع" },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const sourceStock = await tx.stock.findUnique({
        where: {
          productId_warehouseId: {
            productId: validatedData.productId,
            warehouseId: validatedData.fromWarehouseId,
          },
        },
      });

      if (!sourceStock) {
        throw new Error("المخزون غير موجود في المستودع المصدر");
      }

      const availableQty = Number(sourceStock.availableQuantity);
      if (availableQty < validatedData.quantity) {
        throw new Error(
          `الكمية المتاحة (${availableQty}) غير كافية للتحويل`
        );
      }

      const product = await tx.product.findUnique({
        where: { id: validatedData.productId },
      });

      const unitCost = Number(sourceStock.avgCost);

      // Decrease source stock
      const newSourceQty = Number(sourceStock.quantity) - validatedData.quantity;
      await tx.stock.update({
        where: { id: sourceStock.id },
        data: {
          quantity: newSourceQty,
          availableQuantity: availableQty - validatedData.quantity,
          totalValue: newSourceQty * unitCost,
        },
      });

      // Increase or create destination stock
      const destStock = await tx.stock.findUnique({
        where: {
          productId_warehouseId: {
            productId: validatedData.productId,
            warehouseId: validatedData.toWarehouseId,
          },
        },
      });

      if (destStock) {
        const destQty = Number(destStock.quantity) + validatedData.quantity;
        const destAvg =
          (Number(destStock.avgCost) * Number(destStock.quantity) +
            unitCost * validatedData.quantity) /
          destQty;
        await tx.stock.update({
          where: { id: destStock.id },
          data: {
            quantity: destQty,
            availableQuantity: Number(destStock.availableQuantity) + validatedData.quantity,
            avgCost: destAvg,
            totalValue: destQty * destAvg,
          },
        });
      } else {
        await tx.stock.create({
          data: {
            productId: validatedData.productId,
            warehouseId: validatedData.toWarehouseId,
            quantity: validatedData.quantity,
            availableQuantity: validatedData.quantity,
            avgCost: unitCost,
            totalValue: unitCost * validatedData.quantity,
          },
        });
      }

      // Create movement records
      const transferRef = `TRF-${Date.now()}`;

      const outMovement = await tx.stockMovement.create({
        data: {
          productId: validatedData.productId,
          warehouseId: validatedData.fromWarehouseId,
          movementType: "TRANSFER_OUT",
          quantity: -validatedData.quantity,
          quantityBefore: Number(sourceStock.quantity),
          quantityAfter: newSourceQty,
          unitCost,
          totalCost: unitCost * validatedData.quantity,
          referenceType: "transfer",
          referenceId: transferRef,
          notes: `تحويل إلى مستودع آخر${validatedData.notes ? ` - ${validatedData.notes}` : ""}`,
          userId: session.user.id,
        },
      });

      const inQty = destStock
        ? Number(destStock.quantity) + validatedData.quantity
        : validatedData.quantity;

      await tx.stockMovement.create({
        data: {
          productId: validatedData.productId,
          warehouseId: validatedData.toWarehouseId,
          movementType: "TRANSFER_IN",
          quantity: validatedData.quantity,
          quantityBefore: destStock ? Number(destStock.quantity) : 0,
          quantityAfter: inQty,
          unitCost,
          totalCost: unitCost * validatedData.quantity,
          referenceType: "transfer",
          referenceId: transferRef,
          notes: `تحويل من مستودع آخر${validatedData.notes ? ` - ${validatedData.notes}` : ""}`,
          userId: session.user.id,
        },
      });

      return { movement: outMovement, transferRef };
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "stock_transfer",
        resourceId: result.transferRef,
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
    console.error("Error creating transfer:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "فشل في تحويل المخزون" },
      { status: 500 }
    );
  }
}

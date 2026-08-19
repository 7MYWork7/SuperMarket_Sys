import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const countingSchema = z.object({
  productId: z.string(),
  warehouseId: z.string(),
  countedQuantity: z.number().min(0, "الكمية يجب أن تكون صفر أو أكثر"),
  notes: z.string().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const warehouseId = searchParams.get("warehouseId");
    const showDiscrepancies = searchParams.get("discrepancies") === "true";

    const where: Record<string, unknown> = {};
    if (warehouseId) where.warehouseId = warehouseId;

    let stockItems = await prisma.stock.findMany({
      where,
      include: {
        product: {
          include: { category: true, brand: true, unit: true },
        },
        warehouse: true,
      },
      orderBy: { updatedAt: "desc" },
    });

    if (showDiscrepancies) {
      stockItems = stockItems.filter(
        (s) => Number(s.quantity) !== Number(s.availableQuantity)
      );
    }

    return NextResponse.json({ stock: stockItems });
  } catch (error) {
    console.error("Error fetching stock for counting:", error);
    return NextResponse.json(
      { error: "فشل في جلب بيانات المخزون" },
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
    const validatedData = countingSchema.parse(body);

    const result = await prisma.$transaction(async (tx) => {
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

      const systemQty = Number(stock.quantity);
      const diff = validatedData.countedQuantity - systemQty;

      if (diff === 0) {
        return {
          product: await tx.product.findUnique({
            where: { id: validatedData.productId },
          }),
          systemQty,
          countedQty: validatedData.countedQuantity,
          diff: 0,
          message: "المخزون متطابق",
        };
      }

      const product = await tx.product.findUnique({
        where: { id: validatedData.productId },
      });

      const unitCost = Number(stock.avgCost);

      await tx.stock.update({
        where: { id: stock.id },
        data: {
          quantity: validatedData.countedQuantity,
          availableQuantity:
            Number(stock.availableQuantity) + diff,
          totalValue: validatedData.countedQuantity * unitCost,
        },
      });

      await tx.stockMovement.create({
        data: {
          productId: validatedData.productId,
          warehouseId: validatedData.warehouseId,
          movementType: "ADJUSTMENT",
          quantity: diff,
          quantityBefore: systemQty,
          quantityAfter: validatedData.countedQuantity,
          unitCost,
          totalCost: unitCost * Math.abs(diff),
          referenceType: "counting",
          referenceId: `CNT-${Date.now()}`,
          notes: `عد المخزون${validatedData.notes ? ` - ${validatedData.notes}` : ""} | الفرق: ${diff > 0 ? "+" : ""}${diff}`,
          userId: session.user.id,
        },
      });

      return {
        product,
        systemQty,
        countedQty: validatedData.countedQuantity,
        diff,
        message: diff > 0 ? `زيادة ${diff}` : `نقص ${Math.abs(diff)}`,
      };
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "stock_counting",
        resourceId: `CNT-${Date.now()}`,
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
    console.error("Error in stock counting:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "فشل في عد المخزون" },
      { status: 500 }
    );
  }
}

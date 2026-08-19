import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const damagedSchema = z.object({
  productId: z.string(),
  warehouseId: z.string(),
  quantity: z.number().positive("الكمية يجب أن تكون موجبة"),
  type: z.enum(["DAMAGE", "EXPIRED"]),
  reason: z.string().optional(),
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
          user: { select: { id: true, fullName: true } },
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
        totalPages: Math.ceil(total / limit),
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
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const body = await request.json();
    const validatedData = damagedSchema.parse(body);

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

      const availableQty = Number(stock.availableQuantity);
      if (availableQty < validatedData.quantity) {
        throw new Error(
          `الكمية المتاحة (${availableQty}) غير كافية`
        );
      }

      const product = await tx.product.findUnique({
        where: { id: validatedData.productId },
      });

      const currentQty = Number(stock.quantity);
      const newQty = currentQty - validatedData.quantity;
      const unitCost = Number(stock.avgCost);

      await tx.stock.update({
        where: { id: stock.id },
        data: {
          quantity: newQty,
          availableQuantity: availableQty - validatedData.quantity,
          totalValue: newQty * unitCost,
        },
      });

      const movementType = validatedData.type as "DAMAGE" | "EXPIRED";
      const typeLabel = movementType === "DAMAGE" ? "تلف" : "انتهاء صلاحية";

      const movement = await tx.stockMovement.create({
        data: {
          productId: validatedData.productId,
          warehouseId: validatedData.warehouseId,
          movementType,
          quantity: -validatedData.quantity,
          quantityBefore: currentQty,
          quantityAfter: newQty,
          unitCost,
          totalCost: unitCost * validatedData.quantity,
          referenceType: movementType.toLowerCase(),
          referenceId: `${movementType === "DAMAGE" ? "DMG" : "EXP"}-${Date.now()}`,
          notes: `${typeLabel}${validatedData.reason ? ` - ${validatedData.reason}` : ""}${validatedData.notes ? ` - ${validatedData.notes}` : ""}`,
          userId: session.user.id,
        },
        include: {
          product: true,
          warehouse: true,
          user: true,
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
    console.error("Error recording damaged item:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "فشل في تسجيل التالف" },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const warehouseSchema = z.object({
  name: z.string().min(1).optional(),
  nameAr: z.string().min(1).optional(),
  code: z.string().min(1).optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const warehouse = await prisma.warehouse.findUnique({
      where: { id: params.id },
      include: {
        stock: {
          include: {
            product: {
              select: {
                id: true,
                nameAr: true,
                sku: true,
                sellingPrice: true,
                costPrice: true,
              },
            },
          },
          orderBy: { quantity: "desc" },
        },
      },
    });

    if (!warehouse) {
      return NextResponse.json(
        { error: "المستودع غير موجود" },
        { status: 404 }
      );
    }

    return NextResponse.json(warehouse);
  } catch (error) {
    console.error("Error fetching warehouse:", error);
    return NextResponse.json(
      { error: "فشل في جلب المستودع" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const body = await request.json();
    const validatedData = warehouseSchema.parse(body);

    const oldWarehouse = await prisma.warehouse.findUnique({
      where: { id: params.id },
    });

    if (!oldWarehouse) {
      return NextResponse.json(
        { error: "المستودع غير موجود" },
        { status: 404 }
      );
    }

    if (validatedData.code && validatedData.code !== oldWarehouse.code) {
      const existing = await prisma.warehouse.findUnique({
        where: { code: validatedData.code },
      });
      if (existing) {
        return NextResponse.json(
          { error: "يوجد مستودع بنفس الكود" },
          { status: 400 }
        );
      }
    }

    if (validatedData.isDefault) {
      await prisma.warehouse.updateMany({
        where: { isDefault: true, id: { not: params.id } },
        data: { isDefault: false },
      });
    }

    const warehouse = await prisma.warehouse.update({
      where: { id: params.id },
      data: validatedData,
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "update",
        resource: "warehouse",
        resourceId: warehouse.id,
        oldData: oldWarehouse as any,
        newData: warehouse as any,
      },
    });

    return NextResponse.json(warehouse);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }
    console.error("Error updating warehouse:", error);
    return NextResponse.json(
      { error: "فشل في تحديث المستودع" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const warehouse = await prisma.warehouse.findUnique({
      where: { id: params.id },
      include: {
        _count: {
          select: {
            stock: { where: { quantity: { gt: 0 } } },
            sales: true,
            purchases: true,
            stockMovements: true,
          },
        },
      },
    });

    if (!warehouse) {
      return NextResponse.json(
        { error: "المستودع غير موجود" },
        { status: 404 }
      );
    }

    if (warehouse.isDefault) {
      return NextResponse.json(
        { error: "لا يمكن حذف المستودع الافتراضي" },
        { status: 400 }
      );
    }

    if (warehouse._count.stock > 0) {
      return NextResponse.json(
        { error: "لا يمكن حذف المستودع لوجود مخزون به" },
        { status: 400 }
      );
    }

    const updated = await prisma.warehouse.update({
      where: { id: params.id },
      data: { isActive: false },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "delete",
        resource: "warehouse",
        resourceId: params.id,
        oldData: warehouse as any,
      },
    });

    return NextResponse.json({ message: "تم تعطيل المستودع بنجاح" });
  } catch (error) {
    console.error("Error deleting warehouse:", error);
    return NextResponse.json(
      { error: "فشل في حذف المستودع" },
      { status: 500 }
    );
  }
}

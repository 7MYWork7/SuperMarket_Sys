import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const unitSchema = z.object({
  name: z.string().min(1).optional(),
  nameAr: z.string().min(1).optional(),
  abbreviation: z.string().min(1).optional(),
  abbreviationAr: z.string().min(1).optional(),
  conversionRate: z.number().positive().optional(),
  isDecimal: z.boolean().optional(),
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

    const unit = await prisma.unit.findUnique({
      where: { id: params.id },
      include: { _count: { select: { products: true } } },
    });

    if (!unit) {
      return NextResponse.json({ error: "وحدة القياس غير موجودة" }, { status: 404 });
    }

    return NextResponse.json(unit);
  } catch (error) {
    console.error("Error fetching unit:", error);
    return NextResponse.json({ error: "فشل في جلب وحدة القياس" }, { status: 500 });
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
    const validatedData = unitSchema.parse(body);

    const oldUnit = await prisma.unit.findUnique({ where: { id: params.id } });

    const unit = await prisma.unit.update({
      where: { id: params.id },
      data: validatedData,
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "update",
        resource: "unit",
        resourceId: unit.id,
        oldData: oldUnit as any,
        newData: unit as any,
      },
    });

    return NextResponse.json(unit);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }
    console.error("Error updating unit:", error);
    return NextResponse.json({ error: "فشل في تحديث وحدة القياس" }, { status: 500 });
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

    const unit = await prisma.unit.findUnique({
      where: { id: params.id },
      include: { _count: { select: { products: true } } },
    });

    if (!unit) {
      return NextResponse.json({ error: "وحدة القياس غير موجودة" }, { status: 404 });
    }

    if (unit._count.products > 0) {
      return NextResponse.json(
        { error: "لا يمكن حذف وحدة القياس لوجود منتجات مرتبطة بها" },
        { status: 400 }
      );
    }

    await prisma.unit.delete({ where: { id: params.id } });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "delete",
        resource: "unit",
        resourceId: params.id,
        oldData: unit as any,
      },
    });

    return NextResponse.json({ message: "تم حذف وحدة القياس بنجاح" });
  } catch (error) {
    console.error("Error deleting unit:", error);
    return NextResponse.json({ error: "فشل في حذف وحدة القياس" }, { status: 500 });
  }
}

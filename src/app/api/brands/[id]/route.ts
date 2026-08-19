import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const brandSchema = z.object({
  name: z.string().min(1).optional(),
  nameAr: z.string().min(1).optional(),
  description: z.string().optional(),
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

    const brand = await prisma.brand.findUnique({
      where: { id: params.id },
      include: { _count: { select: { products: true } } },
    });

    if (!brand) {
      return NextResponse.json({ error: "العلامة التجارية غير موجودة" }, { status: 404 });
    }

    return NextResponse.json(brand);
  } catch (error) {
    console.error("Error fetching brand:", error);
    return NextResponse.json({ error: "فشل في جلب العلامة التجارية" }, { status: 500 });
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
    const validatedData = brandSchema.parse(body);

    const oldBrand = await prisma.brand.findUnique({ where: { id: params.id } });

    const brand = await prisma.brand.update({
      where: { id: params.id },
      data: validatedData,
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "update",
        resource: "brand",
        resourceId: brand.id,
        oldData: oldBrand as any,
        newData: brand as any,
      },
    });

    return NextResponse.json(brand);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }
    console.error("Error updating brand:", error);
    return NextResponse.json({ error: "فشل في تحديث العلامة التجارية" }, { status: 500 });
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

    const brand = await prisma.brand.findUnique({
      where: { id: params.id },
      include: { _count: { select: { products: true } } },
    });

    if (!brand) {
      return NextResponse.json({ error: "العلامة التجارية غير موجودة" }, { status: 404 });
    }

    if (brand._count.products > 0) {
      return NextResponse.json(
        { error: "لا يمكن حذف العلامة التجارية لوجود منتجات مرتبطة بها" },
        { status: 400 }
      );
    }

    await prisma.brand.delete({ where: { id: params.id } });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "delete",
        resource: "brand",
        resourceId: params.id,
        oldData: brand as any,
      },
    });

    return NextResponse.json({ message: "تم حذف العلامة التجارية بنجاح" });
  } catch (error) {
    console.error("Error deleting brand:", error);
    return NextResponse.json({ error: "فشل في حذف العلامة التجارية" }, { status: 500 });
  }
}

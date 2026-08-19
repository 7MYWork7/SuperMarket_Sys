import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const supplierUpdateSchema = z.object({
  name: z.string().min(1).optional(),
  nameAr: z.string().min(1).optional(),
  email: z.string().email().optional().nullable(),
  phone: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  taxNumber: z.string().optional().nullable(),
  contactPerson: z.string().optional().nullable(),
  paymentTerms: z.number().min(0).optional(),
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

    const supplier = await prisma.supplier.findUnique({
      where: { id: params.id },
      include: {
        purchases: {
          orderBy: { createdAt: "desc" },
          take: 50,
          include: { items: true, payments: true },
        },
        transactions: {
          orderBy: { createdAt: "desc" },
          take: 50,
        },
        _count: { select: { purchases: true } },
      },
    });

    if (!supplier) {
      return NextResponse.json({ error: "المورد غير موجود" }, { status: 404 });
    }

    return NextResponse.json(supplier);
  } catch (error) {
    console.error("Error fetching supplier:", error);
    return NextResponse.json({ error: "فشل في جلب بيانات المورد" }, { status: 500 });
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
    const validatedData = supplierUpdateSchema.parse(body);

    const oldSupplier = await prisma.supplier.findUnique({ where: { id: params.id } });

    const supplier = await prisma.supplier.update({
      where: { id: params.id },
      data: validatedData,
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "update",
        resource: "supplier",
        resourceId: supplier.id,
        oldData: oldSupplier as any,
        newData: supplier as any,
      },
    });

    return NextResponse.json(supplier);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "بيانات غير صالحة", details: error.errors }, { status: 400 });
    }
    console.error("Error updating supplier:", error);
    return NextResponse.json({ error: "فشل في تحديث المورد" }, { status: 500 });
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

    const supplier = await prisma.supplier.findUnique({
      where: { id: params.id },
      include: { _count: { select: { purchases: true } } },
    });

    if (!supplier) {
      return NextResponse.json({ error: "المورد غير موجود" }, { status: 404 });
    }

    if (supplier._count.purchases > 0) {
      return NextResponse.json(
        { error: "لا يمكن حذف المورد لوجود مشتريات مرتبطة به" },
        { status: 400 }
      );
    }

    await prisma.supplier.delete({ where: { id: params.id } });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "delete",
        resource: "supplier",
        resourceId: params.id,
        oldData: supplier as any,
      },
    });

    return NextResponse.json({ message: "تم حذف المورد بنجاح" });
  } catch (error) {
    console.error("Error deleting supplier:", error);
    return NextResponse.json({ error: "فشل في حذف المورد" }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, sanitizeAuditData } from "@/lib/rbac";
import { z } from "zod";

const supplierUpdateSchema = z.object({
  name: z.string().optional(),
  nameAr: z.string().min(1).optional(),
  email: z.string().email().optional().nullable().or(z.literal("")),
  phone: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  taxNumber: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  isActive: z.boolean().optional(),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { error } = await requirePermission("suppliers", "read");
    if (error) return error;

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
    const { session, error } = await requirePermission("suppliers", "update");
    if (error) return error;

    const body = await request.json();
    const validatedData = supplierUpdateSchema.parse(body);

    const oldSupplier = await prisma.supplier.findUnique({ where: { id: params.id } });
    if (!oldSupplier) {
      return NextResponse.json({ error: "المورد غير موجود" }, { status: 404 });
    }

    const updateData: Record<string, unknown> = { ...validatedData };
    if (typeof updateData.name === "string" && !updateData.name.trim()) {
      delete updateData.name;
    }
    if (updateData.email === "") {
      updateData.email = null;
    }

    const supplier = await prisma.supplier.update({
      where: { id: params.id },
      data: updateData,
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "update",
        resource: "supplier",
        resourceId: supplier.id,
        oldData: sanitizeAuditData(oldSupplier),
        newData: sanitizeAuditData(supplier),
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
    const { session, error } = await requirePermission("suppliers", "delete");
    if (error) return error;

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
        oldData: sanitizeAuditData(supplier),
      },
    });

    return NextResponse.json({ message: "تم حذف المورد بنجاح" });
  } catch (error) {
    console.error("Error deleting supplier:", error);
    return NextResponse.json({ error: "فشل في حذف المورد" }, { status: 500 });
  }
}

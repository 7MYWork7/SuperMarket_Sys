import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, sanitizeAuditData } from "@/lib/rbac";
import { z } from "zod";

const customerUpdateSchema = z.object({
  name: z.string().optional(),
  nameAr: z.string().min(1).optional(),
  email: z.string().email().optional().nullable().or(z.literal("")),
  phone: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  taxNumber: z.string().optional().nullable(),
  creditLimit: z.number().min(0).optional(),
  notes: z.string().optional().nullable(),
  isActive: z.boolean().optional(),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { error } = await requirePermission("customers", "read");
    if (error) return error;

    const customer = await prisma.customer.findUnique({
      where: { id: params.id },
      include: {
        sales: {
          orderBy: { createdAt: "desc" },
          take: 50,
          include: { items: true, payments: true },
        },
        transactions: {
          orderBy: { createdAt: "desc" },
          take: 50,
        },
        loyaltyTransactions: {
          orderBy: { createdAt: "desc" },
          take: 50,
        },
        _count: { select: { sales: true } },
      },
    });

    if (!customer) {
      return NextResponse.json({ error: "العميل غير موجود" }, { status: 404 });
    }

    return NextResponse.json(customer);
  } catch (error) {
    console.error("Error fetching customer:", error);
    return NextResponse.json({ error: "فشل في جلب بيانات العميل" }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requirePermission("customers", "update");
    if (error) return error;

    const body = await request.json();
    const validatedData = customerUpdateSchema.parse(body);

    const oldCustomer = await prisma.customer.findUnique({ where: { id: params.id } });
    if (!oldCustomer) {
      return NextResponse.json({ error: "العميل غير موجود" }, { status: 404 });
    }

    const updateData: Record<string, unknown> = { ...validatedData };
    if (typeof updateData.name === "string" && !updateData.name.trim()) {
      delete updateData.name;
    }
    if (updateData.email === "") {
      updateData.email = null;
    }

    const customer = await prisma.customer.update({
      where: { id: params.id },
      data: updateData,
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "update",
        resource: "customer",
        resourceId: customer.id,
        oldData: sanitizeAuditData(oldCustomer),
        newData: sanitizeAuditData(customer),
      },
    });

    return NextResponse.json(customer);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "بيانات غير صالحة", details: error.errors }, { status: 400 });
    }
    console.error("Error updating customer:", error);
    return NextResponse.json({ error: "فشل في تحديث العميل" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requirePermission("customers", "delete");
    if (error) return error;

    const customer = await prisma.customer.findUnique({
      where: { id: params.id },
      include: { _count: { select: { sales: true } } },
    });

    if (!customer) {
      return NextResponse.json({ error: "العميل غير موجود" }, { status: 404 });
    }

    if (customer._count.sales > 0) {
      return NextResponse.json(
        { error: "لا يمكن حذف العميل لوجود مبيعات مرتبطة به" },
        { status: 400 }
      );
    }

    await prisma.customer.delete({ where: { id: params.id } });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "delete",
        resource: "customer",
        resourceId: params.id,
        oldData: sanitizeAuditData(customer),
      },
    });

    return NextResponse.json({ message: "تم حذف العميل بنجاح" });
  } catch (error) {
    console.error("Error deleting customer:", error);
    return NextResponse.json({ error: "فشل في حذف العميل" }, { status: 500 });
  }
}

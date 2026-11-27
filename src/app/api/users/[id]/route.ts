import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, sanitizeAuditData } from "@/lib/rbac";
import { z } from "zod";
import bcrypt from "bcryptjs";

const userUpdateSchema = z.object({
  email: z.string().email().optional(),
  fullName: z.string().min(1).optional(),
  phone: z.string().optional().nullable(),
  roleId: z.string().optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(6).optional(),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { error } = await requirePermission("users", "read");
    if (error) return error;

    const user = await prisma.user.findUnique({
      where: { id: params.id },
      select: {
        id: true,
        username: true,
        email: true,
        fullName: true,
        phone: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        role: {
          select: {
            id: true,
            name: true,
            nameAr: true,
            permissions: {
              select: {
                permission: { select: { resource: true, action: true } },
              },
            },
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json({ error: "المستخدم غير موجود" }, { status: 404 });
    }

    return NextResponse.json(user);
  } catch (error) {
    console.error("Error fetching user:", error);
    return NextResponse.json({ error: "فشل في جلب بيانات المستخدم" }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requirePermission("users", "update");
    if (error) return error;

    const body = await request.json();
    const validatedData = userUpdateSchema.parse(body);

    const oldUser = await prisma.user.findUnique({ where: { id: params.id } });

    const updateData: Record<string, unknown> = { ...validatedData };
    if (validatedData.password) {
      updateData.passwordHash = await bcrypt.hash(validatedData.password, 12);
      delete updateData.password;
    }

    const user = await prisma.user.update({
      where: { id: params.id },
      data: updateData,
      select: {
        id: true,
        username: true,
        email: true,
        fullName: true,
        phone: true,
        isActive: true,
        role: { select: { id: true, name: true, nameAr: true } },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "update",
        resource: "user",
        resourceId: user.id,
        oldData: sanitizeAuditData(oldUser),
        newData: sanitizeAuditData(user),
      },
    });

    return NextResponse.json(user);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "بيانات غير صالحة", details: error.errors }, { status: 400 });
    }
    console.error("Error updating user:", error);
    return NextResponse.json({ error: "فشل في تحديث المستخدم" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requirePermission("users", "delete");
    if (error) return error;

    if (params.id === session.user.id) {
      return NextResponse.json({ error: "لا يمكن حذف حسابك الخاص" }, { status: 400 });
    }

    const user = await prisma.user.findUnique({ where: { id: params.id } });
    if (!user) {
      return NextResponse.json({ error: "المستخدم غير موجود" }, { status: 404 });
    }

    const [
      salesCount,
      purchasesCount,
      expensesCount,
      incomesCount,
      movementsCount,
      registersCount,
      auditLogsCount,
      saleReturnsCount,
      purchaseReturnsCount,
    ] = await Promise.all([
      prisma.sale.count({ where: { userId: params.id } }),
      prisma.purchase.count({ where: { userId: params.id } }),
      prisma.expense.count({ where: { userId: params.id } }),
      prisma.income.count({ where: { userId: params.id } }),
      prisma.stockMovement.count({ where: { userId: params.id } }),
      prisma.cashRegister.count({ where: { userId: params.id } }),
      prisma.auditLog.count({ where: { userId: params.id } }),
      prisma.saleReturn.count({ where: { userId: params.id } }),
      prisma.purchaseReturn.count({ where: { userId: params.id } }),
    ]);

    const hasLinkedRecords =
      salesCount +
        purchasesCount +
        expensesCount +
        incomesCount +
        movementsCount +
        registersCount +
        auditLogsCount +
        saleReturnsCount +
        purchaseReturnsCount >
      0;

    if (hasLinkedRecords) {
      const deactivated = await prisma.user.update({
        where: { id: params.id },
        data: { isActive: false },
        select: {
          id: true,
          username: true,
          email: true,
          fullName: true,
          isActive: true,
        },
      });

      await prisma.auditLog.create({
        data: {
          userId: session.user.id,
          action: "delete",
          resource: "user",
          resourceId: params.id,
          oldData: sanitizeAuditData(user),
          newData: sanitizeAuditData(deactivated),
        },
      });

      return NextResponse.json({
        message: "تم تعطيل المستخدم بنجاح لوجود سجلات مرتبطة به",
        user: deactivated,
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.heldSale.deleteMany({ where: { userId: params.id } });
      await tx.notification.deleteMany({ where: { userId: params.id } });
      await tx.user.delete({ where: { id: params.id } });
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "delete",
        resource: "user",
        resourceId: params.id,
        oldData: sanitizeAuditData(user),
      },
    });

    return NextResponse.json({ message: "تم حذف المستخدم بنجاح" });
  } catch (error) {
    console.error("Error deleting user:", error);
    return NextResponse.json({ error: "فشل في حذف المستخدم" }, { status: 500 });
  }
}

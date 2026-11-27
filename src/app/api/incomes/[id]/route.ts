import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  requirePermission,
  SAFE_USER_SELECT,
  sanitizeAuditData,
} from "@/lib/rbac";
import { roundMoney } from "@/lib/date-utils";
import { z } from "zod";

const incomeUpdateSchema = z.object({
  amount: z.number().positive("المبلغ يجب أن يكون موجباً").optional(),
  description: z.string().optional(),
  descriptionAr: z.string().min(1).optional(),
  categoryId: z.string().min(1).optional(),
  paymentMethod: z
    .enum(["CASH", "CARD", "BANK_TRANSFER", "CREDIT", "MIXED"])
    .optional(),
  incomeDate: z.string().optional(),
  reference: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requirePermission("incomes", "update");
    if (error) return error;

    const oldIncome = await prisma.income.findUnique({
      where: { id: params.id },
    });
    if (!oldIncome) {
      return NextResponse.json({ error: "الإيراد غير موجود" }, { status: 404 });
    }

    const body = await request.json();
    const validated = incomeUpdateSchema.parse(body);

    const updateData: Record<string, unknown> = {};
    if (validated.amount !== undefined) {
      updateData.amount = roundMoney(validated.amount);
    }
    if (validated.descriptionAr !== undefined) {
      updateData.descriptionAr = validated.descriptionAr.trim();
    }
    if (validated.description !== undefined) {
      updateData.description =
        validated.description.trim() ||
        validated.descriptionAr?.trim() ||
        oldIncome.description;
    }
    if (validated.categoryId !== undefined) {
      updateData.categoryId = validated.categoryId;
    }
    if (validated.paymentMethod !== undefined) {
      updateData.paymentMethod = validated.paymentMethod;
    }
    if (validated.incomeDate) {
      updateData.incomeDate = new Date(validated.incomeDate);
    }
    if (validated.reference !== undefined) {
      updateData.reference = validated.reference?.trim() || null;
    }
    if (validated.notes !== undefined) {
      updateData.notes = validated.notes?.trim() || null;
    }

    const income = await prisma.income.update({
      where: { id: params.id },
      data: updateData,
      include: {
        category: true,
        user: { select: SAFE_USER_SELECT },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "update",
        resource: "income",
        resourceId: income.id,
        oldData: sanitizeAuditData(oldIncome),
        newData: sanitizeAuditData(income),
      },
    });

    return NextResponse.json(income);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }
    console.error("Error updating income:", error);
    return NextResponse.json(
      { error: "فشل في تحديث الإيراد" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requirePermission("incomes", "delete");
    if (error) return error;

    const existing = await prisma.income.findUnique({
      where: { id: params.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "الإيراد غير موجود" }, { status: 404 });
    }

    await prisma.income.delete({ where: { id: params.id } });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "delete",
        resource: "income",
        resourceId: params.id,
        oldData: sanitizeAuditData(existing),
      },
    });

    return NextResponse.json({ message: "تم حذف الإيراد بنجاح" });
  } catch (error) {
    console.error("Error deleting income:", error);
    return NextResponse.json(
      { error: "فشل في حذف الإيراد" },
      { status: 500 }
    );
  }
}

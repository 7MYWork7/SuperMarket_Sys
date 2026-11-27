import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, sanitizeAuditData } from "@/lib/rbac";
import { parseStartOfDay, parseEndOfDay } from "@/lib/date-utils";
import { z } from "zod";

const promotionUpdateSchema = z.object({
  name: z.string().optional(),
  nameAr: z.string().min(1).optional(),
  code: z.string().optional().nullable(),
  type: z
    .enum(["PERCENTAGE", "FIXED_AMOUNT", "BUY_X_GET_Y", "BUNDLE_PRICE"])
    .optional(),
  value: z.number().min(0).optional(),
  minQuantity: z.number().positive().optional(),
  minPurchase: z.number().min(0).optional(),
  maxDiscount: z.number().min(0).optional().nullable(),
  productId: z.string().optional().nullable(),
  categoryId: z.string().optional().nullable(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  isActive: z.boolean().optional(),
  priority: z.number().int().optional(),
  notes: z.string().optional().nullable(),
});

function parsePromoDate(raw: string, isEnd: boolean): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    return isEnd ? parseEndOfDay(raw.trim()) : parseStartOfDay(raw.trim());
  }
  return new Date(raw);
}

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { error } = await requirePermission("promotions", "read");
    if (error) return error;

    const promotion = await prisma.promotion.findUnique({
      where: { id: params.id },
      include: {
        product: { select: { id: true, nameAr: true, sku: true } },
        category: { select: { id: true, nameAr: true } },
      },
    });

    if (!promotion) {
      return NextResponse.json({ error: "العرض غير موجود" }, { status: 404 });
    }

    return NextResponse.json(promotion);
  } catch (error) {
    console.error("Error fetching promotion:", error);
    return NextResponse.json(
      { error: "فشل في جلب العرض الترويجي" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requirePermission("promotions", "update");
    if (error) return error;

    const existing = await prisma.promotion.findUnique({
      where: { id: params.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "العرض غير موجود" }, { status: 404 });
    }

    const body = await request.json();
    const validated = promotionUpdateSchema.parse(body);

    const startDate = validated.startDate
      ? parsePromoDate(validated.startDate, false)
      : existing.startDate;
    const endDate = validated.endDate
      ? parsePromoDate(validated.endDate, true)
      : existing.endDate;

    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      return NextResponse.json(
        { error: "تواريخ العرض غير صالحة" },
        { status: 400 }
      );
    }
    if (endDate < startDate) {
      return NextResponse.json(
        { error: "تاريخ النهاية يجب أن يكون بعد تاريخ البداية" },
        { status: 400 }
      );
    }

    let nextCode = existing.code;
    if (validated.code !== undefined) {
      nextCode = validated.code?.trim() || null;
      if (nextCode && nextCode !== existing.code) {
        const dup = await prisma.promotion.findUnique({
          where: { code: nextCode },
        });
        if (dup) {
          return NextResponse.json(
            { error: "كود العرض مستخدم بالفعل" },
            { status: 400 }
          );
        }
      }
    }

    const nextType = validated.type ?? existing.type;
    const nextValue =
      validated.value !== undefined ? validated.value : Number(existing.value);
    if (nextType === "PERCENTAGE" && nextValue > 100) {
      return NextResponse.json(
        { error: "نسبة الخصم يجب ألا تتجاوز 100%" },
        { status: 400 }
      );
    }

    const updated = await prisma.promotion.update({
      where: { id: params.id },
      data: {
        name: validated.name !== undefined ? validated.name.trim() || existing.name : existing.name,
        nameAr: validated.nameAr !== undefined ? validated.nameAr.trim() : existing.nameAr,
        code: nextCode,
        type: nextType,
        value: nextValue,
        minQuantity:
          validated.minQuantity !== undefined
            ? validated.minQuantity
            : existing.minQuantity,
        minPurchase:
          validated.minPurchase !== undefined
            ? validated.minPurchase
            : existing.minPurchase,
        maxDiscount:
          validated.maxDiscount !== undefined
            ? validated.maxDiscount
            : existing.maxDiscount,
        productId:
          validated.productId !== undefined
            ? validated.productId || null
            : existing.productId,
        categoryId:
          validated.categoryId !== undefined
            ? validated.categoryId || null
            : existing.categoryId,
        startDate,
        endDate,
        isActive:
          validated.isActive !== undefined
            ? validated.isActive
            : existing.isActive,
        priority:
          validated.priority !== undefined
            ? validated.priority
            : existing.priority,
        notes: validated.notes !== undefined ? validated.notes : existing.notes,
      },
      include: {
        product: { select: { id: true, nameAr: true, sku: true } },
        category: { select: { id: true, nameAr: true } },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "update",
        resource: "promotion",
        resourceId: updated.id,
        oldData: sanitizeAuditData(existing),
        newData: sanitizeAuditData(updated),
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }
    console.error("Error updating promotion:", error);
    return NextResponse.json(
      { error: "فشل في تحديث العرض الترويجي" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requirePermission("promotions", "delete");
    if (error) return error;

    const existing = await prisma.promotion.findUnique({
      where: { id: params.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "العرض غير موجود" }, { status: 404 });
    }

    await prisma.promotion.delete({ where: { id: params.id } });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "delete",
        resource: "promotion",
        resourceId: params.id,
        oldData: sanitizeAuditData(existing),
      },
    });

    return NextResponse.json({ message: "تم حذف العرض الترويجي بنجاح" });
  } catch (error) {
    console.error("Error deleting promotion:", error);
    return NextResponse.json(
      { error: "فشل في حذف العرض الترويجي" },
      { status: 500 }
    );
  }
}

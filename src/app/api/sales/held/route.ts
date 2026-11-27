import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  requirePermission,
  requireAnyPermission,
  hasPermission,
  SAFE_USER_SELECT,
  sanitizeAuditData,
} from "@/lib/rbac";
import { nextSequence, formatDailyDocNumber } from "@/lib/sequences";
import { roundMoney } from "@/lib/date-utils";
import { z } from "zod";

const heldCartItemSchema = z.object({
  id: z.string().optional(),
  productId: z.string().min(1),
  name: z.string().optional(),
  nameAr: z.string().min(1),
  barcode: z.string().optional().nullable(),
  quantity: z.number().positive(),
  unitPrice: z.number().min(0),
  discount: z.number().min(0).default(0),
  discountPercent: z.number().min(0).max(100).default(0),
  taxRate: z.number().min(0).max(100).default(0),
  taxAmount: z.number().min(0).default(0),
  total: z.number().min(0),
  costPrice: z.number().min(0).default(0),
  unitId: z.string().min(1),
  isDecimal: z.boolean().optional(),
});

const heldSaleSchema = z.object({
  customerId: z.string().optional().nullable(),
  warehouseId: z.string().optional().nullable(),
  items: z.array(heldCartItemSchema).min(1),
  payments: z
    .array(
      z.object({
        method: z.enum(["CASH", "CARD", "BANK_TRANSFER", "CREDIT"]),
        amount: z.number().min(0),
      })
    )
    .optional(),
  subtotal: z.number().min(0),
  discount: z.number().min(0).default(0),
  taxAmount: z.number().min(0).default(0),
  total: z.number().min(0),
  notes: z.string().optional(),
});

export async function GET(_request: NextRequest) {
  try {
    const { error } = await requirePermission("sales", "read");
    if (error) return error;

    const heldSales = await prisma.heldSale.findMany({
      include: {
        customer: {
          select: {
            id: true,
            code: true,
            name: true,
            nameAr: true,
            phone: true,
            creditLimit: true,
            currentBalance: true,
          },
        },
        user: { select: SAFE_USER_SELECT },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return NextResponse.json({ heldSales });
  } catch (error) {
    console.error("Error fetching held sales:", error);
    return NextResponse.json(
      { error: "فشل في جلب العمليات المعلقة" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, error } = await requirePermission("sales", "create");
    if (error) return error;

    const body = await request.json();
    const validatedData = heldSaleSchema.parse(body);

    const seq = await nextSequence(prisma, "HOLD");
    const holdNumber = formatDailyDocNumber("HOLD", seq);

    const heldSale = await prisma.heldSale.create({
      data: {
        holdNumber,
        userId: session.user.id,
        customerId: validatedData.customerId || null,
        warehouseId: validatedData.warehouseId || null,
        items: sanitizeAuditData(validatedData.items) ?? [],
        payments: validatedData.payments
          ? sanitizeAuditData(validatedData.payments)
          : undefined,
        subtotal: roundMoney(validatedData.subtotal),
        discount: roundMoney(validatedData.discount),
        taxAmount: roundMoney(validatedData.taxAmount),
        total: roundMoney(validatedData.total),
        notes: validatedData.notes,
      },
      include: {
        customer: {
          select: {
            id: true,
            code: true,
            name: true,
            nameAr: true,
            phone: true,
            creditLimit: true,
            currentBalance: true,
          },
        },
        user: { select: SAFE_USER_SELECT },
      },
    });

    return NextResponse.json(
      {
        heldSale,
        holdId: heldSale.id,
        holdNumber: heldSale.holdNumber,
        message: "تم تعليق الفاتورة بنجاح",
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }

    console.error("Error saving held sale:", error);
    return NextResponse.json(
      { error: "فشل في تعليق العملية" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { session, error } = await requireAnyPermission([
      { resource: "sales", action: "create" },
      { resource: "sales", action: "delete" },
    ]);
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const idParam = searchParams.get("id");
    const holdId = searchParams.get("holdId");
    const lookup = idParam || holdId;

    if (!lookup) {
      return NextResponse.json(
        { error: "معرف العملية المعلقة مطلوب" },
        { status: 400 }
      );
    }

    const existing = await prisma.heldSale.findFirst({
      where: {
        OR: [{ id: lookup }, { holdNumber: lookup }],
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "العملية المعلقة غير موجودة" },
        { status: 404 }
      );
    }

    if (
      existing.userId !== session.user.id &&
      !hasPermission(session, "sales", "delete") &&
      session.user.role !== "Admin"
    ) {
      return NextResponse.json(
        { error: "ليس لديك صلاحية لحذف هذه العملية المعلقة" },
        { status: 403 }
      );
    }

    await prisma.heldSale.delete({ where: { id: existing.id } });

    return NextResponse.json({
      success: true,
      message: `تم حذف العملية المعلقة: ${existing.holdNumber}`,
    });
  } catch (error) {
    console.error("Error deleting held sale:", error);
    return NextResponse.json(
      { error: "فشل في حذف العملية المعلقة" },
      { status: 500 }
    );
  }
}

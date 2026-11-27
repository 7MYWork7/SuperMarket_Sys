import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  requirePermission,
  SAFE_USER_SELECT,
  sanitizeAuditData,
} from "@/lib/rbac";
import {
  parseStartOfDay,
  parseEndOfDay,
  roundMoney,
} from "@/lib/date-utils";
import { z } from "zod";

const expenseSchema = z
  .object({
    amount: z.number().positive("المبلغ يجب أن يكون موجباً"),
    description: z.string().optional(),
    descriptionAr: z.string().optional(),
    categoryId: z.string().min(1, "الفئة مطلوبة"),
    paymentMethod: z
      .enum(["CASH", "CARD", "BANK_TRANSFER", "CREDIT", "MIXED"])
      .default("CASH"),
    expenseDate: z.string().optional(),
    date: z.string().optional(),
    reference: z.string().optional(),
    notes: z.string().optional(),
    cashRegisterId: z.string().optional(),
  })
  .refine(
    (d) => Boolean(d.descriptionAr?.trim() || d.description?.trim()),
    { message: "الوصف مطلوب", path: ["descriptionAr"] }
  );

export async function GET(request: NextRequest) {
  try {
    const { error } = await requirePermission("expenses", "read");
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.max(1, parseInt(searchParams.get("limit") || "50", 10));
    const categoryId = searchParams.get("categoryId");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};
    if (categoryId) where.categoryId = categoryId;
    if (startDate || endDate) {
      const dateFilter: Record<string, Date> = {};
      if (startDate) dateFilter.gte = parseStartOfDay(startDate);
      if (endDate) dateFilter.lte = parseEndOfDay(endDate);
      where.expenseDate = dateFilter;
    }

    const [expenses, total, summaryAgg] = await Promise.all([
      prisma.expense.findMany({
        where,
        include: {
          category: true,
          user: { select: SAFE_USER_SELECT },
        },
        orderBy: { expenseDate: "desc" },
        skip,
        take: limit,
      }),
      prisma.expense.count({ where }),
      prisma.expense.aggregate({
        where,
        _sum: { amount: true },
      }),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));

    return NextResponse.json({
      expenses,
      total,
      page,
      limit,
      totalPages,
      pagination: { total, page, limit, totalPages },
      summary: {
        totalAmount: roundMoney(Number(summaryAgg._sum.amount ?? 0)),
      },
    });
  } catch (error) {
    console.error("Error fetching expenses:", error);
    return NextResponse.json(
      { error: "فشل في جلب المصروفات" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, error } = await requirePermission("expenses", "create");
    if (error) return error;

    const body = await request.json();
    const validatedData = expenseSchema.parse(body);

    const category = await prisma.expenseCategory.findUnique({
      where: { id: validatedData.categoryId },
    });
    if (!category) {
      return NextResponse.json(
        { error: "تصنيف المصروف غير موجود" },
        { status: 400 }
      );
    }

    const descriptionAr =
      validatedData.descriptionAr?.trim() ||
      validatedData.description?.trim() ||
      "";
    const description =
      validatedData.description?.trim() || descriptionAr;

    const dateInput = validatedData.expenseDate || validatedData.date;
    const expenseDate = dateInput ? new Date(dateInput) : new Date();

    let cashRegisterId: string | null = null;
    if (validatedData.cashRegisterId) {
      const reg = await prisma.cashRegister.findUnique({
        where: { id: validatedData.cashRegisterId },
      });
      if (reg && reg.status === "OPEN") {
        cashRegisterId = reg.id;
      }
    } else if (validatedData.paymentMethod === "CASH") {
      const openReg = await prisma.cashRegister.findFirst({
        where: { userId: session.user.id, status: "OPEN", closedAt: null },
        orderBy: { openedAt: "desc" },
      });
      cashRegisterId = openReg?.id ?? null;
    }

    const expense = await prisma.expense.create({
      data: {
        amount: roundMoney(validatedData.amount),
        description,
        descriptionAr,
        categoryId: validatedData.categoryId,
        paymentMethod: validatedData.paymentMethod,
        reference: validatedData.reference?.trim() || null,
        notes: validatedData.notes?.trim() || null,
        expenseDate,
        userId: session.user.id,
        cashRegisterId,
      },
      include: {
        category: true,
        user: { select: SAFE_USER_SELECT },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "expense",
        resourceId: expense.id,
        newData: sanitizeAuditData(expense),
      },
    });

    return NextResponse.json(expense, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }
    console.error("Error creating expense:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء المصروف" },
      { status: 500 }
    );
  }
}

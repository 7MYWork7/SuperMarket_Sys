import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const incomeSchema = z.object({
  amount: z.number().positive("المبلغ يجب أن يكون موجباً"),
  description: z.string().min(1, "الوصف مطلوب"),
  categoryId: z.string().min(1, "الفئة مطلوبة"),
  paymentMethod: z.enum(["CASH", "CARD", "BANK_TRANSFER", "CREDIT", "MIXED"]).default("CASH"),
  date: z.string().optional(),
  notes: z.string().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get("page") || "1");
    const limit = parseInt(searchParams.get("limit") || "50");
    const categoryId = searchParams.get("categoryId");
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};
    if (categoryId) where.categoryId = categoryId;

    const [incomes, total] = await Promise.all([
      prisma.income.findMany({
        where,
        include: {
          category: true,
          user: { select: { id: true, fullName: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.income.count({ where }),
    ]);

    return NextResponse.json({
      incomes,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error("Error fetching incomes:", error);
    return NextResponse.json({ error: "فشل في جلب الإيرادات" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const body = await request.json();
    const validatedData = incomeSchema.parse(body);

    const income = await prisma.income.create({
      data: {
        amount: validatedData.amount,
        description: validatedData.description,
        categoryId: validatedData.categoryId,
        descriptionAr: validatedData.description,
        paymentMethod: validatedData.paymentMethod,
        incomeDate: validatedData.date ? new Date(validatedData.date) : new Date(),
        userId: session.user.id,
      },
      include: { category: true },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "income",
        resourceId: income.id,
        newData: income as any,
      },
    });

    return NextResponse.json(income, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "بيانات غير صالحة", details: error.errors }, { status: 400 });
    }
    console.error("Error creating income:", error);
    return NextResponse.json({ error: "فشل في إنشاء الإيراد" }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { z } from "zod";

const categorySchema = z.object({
  name: z.string().optional(),
  nameAr: z.string().min(1),
  description: z.string().optional(),
});

export async function GET() {
  try {
    const { error } = await requirePermission("expenses", "read");
    if (error) return error;

    const categories = await prisma.expenseCategory.findMany({
      include: { _count: { select: { expenses: true } } },
      orderBy: { nameAr: "asc" },
    });

    return NextResponse.json({ categories });
  } catch (error) {
    console.error("Error fetching expense categories:", error);
    return NextResponse.json({ error: "فشل في جلب فئات المصروفات" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { error } = await requirePermission("expenses", "create");
    if (error) return error;

    const body = await request.json();
    const validatedData = categorySchema.parse(body);

    const category = await prisma.expenseCategory.create({
      data: {
        ...validatedData,
        name: validatedData.name?.trim() || validatedData.nameAr.trim(),
      },
    });

    return NextResponse.json(category, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "بيانات غير صالحة", details: error.errors }, { status: 400 });
    }
    console.error("Error creating expense category:", error);
    return NextResponse.json({ error: "فشل في إنشاء الفئة" }, { status: 500 });
  }
}

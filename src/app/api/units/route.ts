import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, sanitizeAuditData } from "@/lib/rbac";
import { z } from "zod";

const unitSchema = z.object({
  name: z.string().optional(),
  nameAr: z.string().min(1, "الاسم العربي مطلوب"),
  abbreviation: z.string().optional(),
  abbreviationAr: z.string().optional(),
  conversionRate: z
    .number()
    .positive("معامل التحويل يجب أن يكون موجباً")
    .default(1),
  isDecimal: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export async function GET(request: NextRequest) {
  try {
    const { error } = await requirePermission("units", "read");
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search");

    const where: Record<string, unknown> = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { nameAr: { contains: search, mode: "insensitive" } },
      ];
    }

    const units = await prisma.unit.findMany({
      where,
      include: {
        _count: { select: { products: true } },
      },
      orderBy: { nameAr: "asc" },
    });

    return NextResponse.json({ units });
  } catch (error) {
    console.error("Error fetching units:", error);
    return NextResponse.json(
      { error: "فشل في جلب وحدات القياس" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, error } = await requirePermission("units", "create");
    if (error) return error;

    const body = await request.json();
    const validatedData = unitSchema.parse(body);

    const uniqueName =
      validatedData.name?.trim() ||
      `unit-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const abbreviationAr =
      validatedData.abbreviationAr?.trim() ||
      validatedData.nameAr.trim().slice(0, 10);
    const abbreviation =
      validatedData.abbreviation?.trim() ||
      uniqueName.slice(0, 10) ||
      abbreviationAr;

    const existingName = await prisma.unit.findUnique({
      where: { name: uniqueName },
    });
    if (existingName) {
      return NextResponse.json(
        { error: "اسم الوحدة الإنجليزي مستخدم بالفعل" },
        { status: 400 }
      );
    }

    const unit = await prisma.unit.create({
      data: {
        name: uniqueName,
        nameAr: validatedData.nameAr.trim(),
        abbreviation,
        abbreviationAr,
        conversionRate: validatedData.conversionRate,
        isDecimal: validatedData.isDecimal,
        isActive: validatedData.isActive,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "unit",
        resourceId: unit.id,
        newData: sanitizeAuditData(unit),
      },
    });

    return NextResponse.json(unit, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }
    console.error("Error creating unit:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء وحدة القياس" },
      { status: 500 }
    );
  }
}

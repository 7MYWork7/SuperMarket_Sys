import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, sanitizeAuditData } from "@/lib/rbac";
import { z } from "zod";

const brandSchema = z.object({
  name: z.string().optional(),
  nameAr: z.string().min(1, "الاسم العربي مطلوب"),
  description: z.string().optional(),
  isActive: z.boolean().default(true),
});

export async function GET(request: NextRequest) {
  try {
    const { error } = await requirePermission("brands", "read");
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

    const brands = await prisma.brand.findMany({
      where,
      include: {
        _count: { select: { products: true } },
      },
      orderBy: { nameAr: "asc" },
    });

    return NextResponse.json({ brands });
  } catch (error) {
    console.error("Error fetching brands:", error);
    return NextResponse.json({ error: "فشل في جلب العلامات التجارية" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, error } = await requirePermission("brands", "create");
    if (error) return error;

    const body = await request.json();
    const validatedData = brandSchema.parse(body);

    const uniqueName =
      validatedData.name?.trim() ||
      `brand-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    const existing = await prisma.brand.findUnique({
      where: { name: uniqueName },
    });
    if (existing) {
      return NextResponse.json(
        { error: "اسم العلامة التجارية الإنجليزي مستخدم بالفعل" },
        { status: 400 }
      );
    }

    const brand = await prisma.brand.create({
      data: { ...validatedData, name: uniqueName },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "brand",
        resourceId: brand.id,
        newData: sanitizeAuditData(brand),
      },
    });

    return NextResponse.json(brand, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }
    console.error("Error creating brand:", error);
    return NextResponse.json({ error: "فشل في إنشاء العلامة التجارية" }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const brandSchema = z.object({
  name: z.string().optional(),
  nameAr: z.string().min(1, "الاسم العربي مطلوب"),
  description: z.string().optional(),
  isActive: z.boolean().default(true),
});

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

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
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const body = await request.json();
    const validatedData = brandSchema.parse(body);

    const brand = await prisma.brand.create({ data: { ...validatedData, name: validatedData.name || "" } });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "brand",
        resourceId: brand.id,
        newData: brand as any,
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

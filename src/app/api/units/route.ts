import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const unitSchema = z.object({
  name: z.string().optional(),
  nameAr: z.string().min(1, "الاسم العربي مطلوب"),
  abbreviation: z.string().min(1, "الاختصار مطلوب"),
  abbreviationAr: z.string().min(1, "الاختصار العربي مطلوب"),
  conversionRate: z.number().positive("معامل التحويل يجب أن يكون موجباً").default(1),
  isDecimal: z.boolean().default(false),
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
    return NextResponse.json({ error: "فشل في جلب وحدات القياس" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const body = await request.json();
    const validatedData = unitSchema.parse(body);

    const unit = await prisma.unit.create({ data: { ...validatedData, name: validatedData.name || "" } });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "unit",
        resourceId: unit.id,
        newData: unit as any,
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
    return NextResponse.json({ error: "فشل في إنشاء وحدة القياس" }, { status: 500 });
  }
}

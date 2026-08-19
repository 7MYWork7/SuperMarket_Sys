import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const warehouseSchema = z.object({
  name: z.string().optional(),
  nameAr: z.string().min(1, "الاسم العربي مطلوب"),
  code: z.string().min(1, "الكود مطلوب"),
  address: z.string().optional(),
  phone: z.string().optional(),
  isDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

// GET all warehouses with stock summary
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const includeInactive = searchParams.get("includeInactive") === "true";

    const where = includeInactive ? {} : { isActive: true };

    const warehouses = await prisma.warehouse.findMany({
      where,
      include: {
        stock: {
          select: {
            quantity: true,
            totalValue: true,
          },
        },
      },
      orderBy: { nameAr: "asc" },
    });

    const warehousesWithSummary = warehouses.map((w) => ({
      id: w.id,
      name: w.name,
      nameAr: w.nameAr,
      code: w.code,
      address: w.address,
      phone: w.phone,
      isActive: w.isActive,
      isDefault: w.isDefault,
      createdAt: w.createdAt,
      updatedAt: w.updatedAt,
      totalProducts: w.stock.length,
      totalValue: w.stock.reduce((sum, s) => sum + Number(s.totalValue), 0),
    }));

    return NextResponse.json({ warehouses: warehousesWithSummary });
  } catch (error) {
    console.error("Error fetching warehouses:", error);
    return NextResponse.json(
      { error: "فشل في جلب المستودعات" },
      { status: 500 }
    );
  }
}

// POST create warehouse
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const body = await request.json();
    const validatedData = warehouseSchema.parse(body);

    const existing = await prisma.warehouse.findUnique({
      where: { code: validatedData.code },
    });

    if (existing) {
      return NextResponse.json(
        { error: "يوجد مستودع بنفس الكود" },
        { status: 400 }
      );
    }

    if (validatedData.isDefault) {
      await prisma.warehouse.updateMany({
        where: { isDefault: true },
        data: { isDefault: false },
      });
    }

    const warehouse = await prisma.warehouse.create({
      data: { ...validatedData, name: validatedData.name || "" },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "warehouse",
        resourceId: warehouse.id,
        newData: warehouse as any,
      },
    });

    return NextResponse.json(warehouse, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }

    console.error("Error creating warehouse:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء المستودع" },
      { status: 500 }
    );
  }
}

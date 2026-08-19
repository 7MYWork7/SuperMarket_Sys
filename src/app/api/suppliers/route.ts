import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const supplierSchema = z.object({
  code: z.string().optional(),
  name: z.string().optional(),
  nameAr: z.string().min(1, "الاسم العربي مطلوب"),
  email: z.string().email("بريد إلكتروني غير صالح").optional().or(z.literal("")),
  phone: z.string().optional(),
  address: z.string().optional(),
  taxNumber: z.string().optional(),
  isActive: z.boolean().default(true),
  notes: z.string().optional(),
});

// GET all suppliers
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get("page") || "1");
    const limit = parseInt(searchParams.get("limit") || "20");
    const search = searchParams.get("search") || "";

    const skip = (page - 1) * limit;

    const where: any = {};

    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { nameAr: { contains: search, mode: "insensitive" } },
        { code: { contains: search, mode: "insensitive" } },
        { phone: { contains: search, mode: "insensitive" } },
      ];
    }

    const [suppliers, total] = await Promise.all([
      prisma.supplier.findMany({
        where,
        orderBy: { nameAr: "asc" },
        skip,
        take: limit,
      }),
      prisma.supplier.count({ where }),
    ]);

    return NextResponse.json({
      suppliers,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Error fetching suppliers:", error);
    return NextResponse.json(
      { error: "فشل في جلب الموردين" },
      { status: 500 }
    );
  }
}

// POST create supplier
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const body = await request.json();
    const validatedData = supplierSchema.parse(body);

    // Auto-generate code if not provided
    let code = validatedData.code;
    if (!code) {
      const count = await prisma.supplier.count();
      code = `SUP-${String(count + 1).padStart(4, "0")}`;
    }

    const existingCode = await prisma.supplier.findUnique({
      where: { code },
    });

    if (existingCode) {
      return NextResponse.json(
        { error: "رمز المورد موجود بالفعل" },
        { status: 400 }
      );
    }

    const supplier = await prisma.supplier.create({
      data: {
        ...validatedData,
        code,
        name: validatedData.name || "",
        currentBalance: 0,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "supplier",
        resourceId: supplier.id,
        newData: supplier as any,
      },
    });

    return NextResponse.json(supplier, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }

    console.error("Error creating supplier:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء المورد" },
      { status: 500 }
    );
  }
}

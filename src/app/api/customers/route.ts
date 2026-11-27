import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, sanitizeAuditData } from "@/lib/rbac";
import { nextSequence, formatCode } from "@/lib/sequences";
import { z } from "zod";

const customerSchema = z.object({
  code: z.string().optional(),
  name: z.string().optional(),
  nameAr: z.string().min(1, "الاسم العربي مطلوب"),
  email: z.string().email("بريد إلكتروني غير صالح").optional().or(z.literal("")),
  phone: z.string().optional(),
  address: z.string().optional(),
  taxNumber: z.string().optional(),
  creditLimit: z.number().min(0).default(0),
  isActive: z.boolean().default(true),
  notes: z.string().optional(),
});

// GET all customers
export async function GET(request: NextRequest) {
  try {
    const { error } = await requirePermission("customers", "read");
    if (error) return error;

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

    const [customers, total] = await Promise.all([
      prisma.customer.findMany({
        where,
        orderBy: { nameAr: "asc" },
        skip,
        take: limit,
      }),
      prisma.customer.count({ where }),
    ]);

    return NextResponse.json({
      customers,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Error fetching customers:", error);
    return NextResponse.json(
      { error: "فشل في جلب العملاء" },
      { status: 500 }
    );
  }
}

// POST create customer
export async function POST(request: NextRequest) {
  try {
    const { session, error } = await requirePermission("customers", "create");
    if (error) return error;

    const body = await request.json();
    const validatedData = customerSchema.parse(body);

    let code = validatedData.code?.trim();
    if (!code) {
      const seq = await nextSequence(prisma, "CUST");
      code = formatCode("CUST", seq);
    }

    // Check if code already exists
    const existingCode = await prisma.customer.findUnique({
      where: { code },
    });

    if (existingCode) {
      return NextResponse.json(
        { error: "رمز العميل موجود بالفعل" },
        { status: 400 }
      );
    }

    const customer = await prisma.customer.create({
      data: {
        ...validatedData,
        code,
        name: validatedData.name?.trim() || validatedData.nameAr.trim(),
        email: validatedData.email?.trim() || null,
        currentBalance: 0,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "customer",
        resourceId: customer.id,
        newData: sanitizeAuditData(customer),
      },
    });

    return NextResponse.json(customer, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }

    console.error("Error creating customer:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء العميل" },
      { status: 500 }
    );
  }
}

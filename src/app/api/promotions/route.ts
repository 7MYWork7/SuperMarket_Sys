import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, sanitizeAuditData } from "@/lib/rbac";
import { parseStartOfDay, parseEndOfDay } from "@/lib/date-utils";
import { z } from "zod";

const promotionSchema = z.object({
  name: z.string().optional(),
  nameAr: z.string().min(1, "اسم العرض بالعربي مطلوب"),
  code: z.string().optional().nullable(),
  type: z.enum(["PERCENTAGE", "FIXED_AMOUNT", "BUY_X_GET_Y", "BUNDLE_PRICE"]),
  value: z.number().min(0, "قيمة العرض يجب أن تكون موجبة أو صفر"),
  minQuantity: z.number().positive().default(1),
  minPurchase: z.number().min(0).default(0),
  maxDiscount: z.number().min(0).optional().nullable(),
  productId: z.string().optional().nullable(),
  categoryId: z.string().optional().nullable(),
  startDate: z.string().min(1, "تاريخ البداية مطلوب"),
  endDate: z.string().min(1, "تاريخ النهاية مطلوب"),
  isActive: z.boolean().default(true),
  priority: z.number().int().default(0),
  notes: z.string().optional().nullable(),
});

function parsePromoDate(raw: string, isEnd: boolean): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    return isEnd ? parseEndOfDay(raw.trim()) : parseStartOfDay(raw.trim());
  }
  return new Date(raw);
}

export async function GET(request: NextRequest) {
  try {
    const { error } = await requirePermission("promotions", "read");
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const activeOnly = searchParams.get("activeOnly") === "true";
    const search = searchParams.get("search")?.trim() || "";
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.max(
      1,
      Math.min(200, parseInt(searchParams.get("limit") || (activeOnly ? "100" : "20"), 10))
    );
    const skip = (page - 1) * limit;

    const now = new Date();
    const where: Record<string, unknown> = {};

    if (activeOnly) {
      where.isActive = true;
      where.startDate = { lte: now };
      where.endDate = { gte: now };
    }

    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { nameAr: { contains: search, mode: "insensitive" } },
        { code: { contains: search, mode: "insensitive" } },
      ];
    }

    const [promotions, total] = await Promise.all([
      prisma.promotion.findMany({
        where,
        include: {
          product: {
            select: { id: true, nameAr: true, sku: true, sellingPrice: true },
          },
          category: {
            select: { id: true, nameAr: true },
          },
        },
        orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
        skip,
        take: limit,
      }),
      prisma.promotion.count({ where }),
    ]);

    return NextResponse.json({
      promotions,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error("Error fetching promotions:", error);
    return NextResponse.json(
      { error: "فشل في جلب العروض الترويجية" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, error } = await requirePermission("promotions", "create");
    if (error) return error;

    const body = await request.json();
    const validated = promotionSchema.parse(body);

    const startDate = parsePromoDate(validated.startDate, false);
    const endDate = parsePromoDate(validated.endDate, true);
    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      return NextResponse.json(
        { error: "تواريخ العرض غير صالحة" },
        { status: 400 }
      );
    }
    if (endDate < startDate) {
      return NextResponse.json(
        { error: "تاريخ النهاية يجب أن يكون بعد تاريخ البداية" },
        { status: 400 }
      );
    }

    if (validated.type === "PERCENTAGE" && validated.value > 100) {
      return NextResponse.json(
        { error: "نسبة الخصم يجب ألا تتجاوز 100%" },
        { status: 400 }
      );
    }

    if (
      (validated.type === "BUY_X_GET_Y" || validated.type === "BUNDLE_PRICE") &&
      !validated.productId &&
      !validated.categoryId
    ) {
      return NextResponse.json(
        { error: "عروض الكمية والباقات يجب ربطها بمنتج أو فئة محددة" },
        { status: 400 }
      );
    }

    const code = validated.code?.trim() || null;
    if (code) {
      const existing = await prisma.promotion.findUnique({ where: { code } });
      if (existing) {
        return NextResponse.json(
          { error: "كود العرض مستخدم بالفعل" },
          { status: 400 }
        );
      }
    }

    const promotion = await prisma.promotion.create({
      data: {
        name: validated.name?.trim() || validated.nameAr.trim(),
        nameAr: validated.nameAr.trim(),
        code,
        type: validated.type,
        value: validated.value,
        minQuantity: validated.minQuantity,
        minPurchase: validated.minPurchase,
        maxDiscount: validated.maxDiscount ?? null,
        productId: validated.productId || null,
        categoryId: validated.categoryId || null,
        startDate,
        endDate,
        isActive: validated.isActive,
        priority: validated.priority,
        notes: validated.notes || null,
      },
      include: {
        product: { select: { id: true, nameAr: true, sku: true } },
        category: { select: { id: true, nameAr: true } },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "promotion",
        resourceId: promotion.id,
        newData: sanitizeAuditData(promotion),
      },
    });

    return NextResponse.json(promotion, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }
    console.error("Error creating promotion:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء العرض الترويجي" },
      { status: 500 }
    );
  }
}

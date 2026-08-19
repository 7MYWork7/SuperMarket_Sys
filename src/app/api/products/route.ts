import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const productSchema = z.object({
  name: z.string().optional(),
  nameAr: z.string().min(1, "الاسم العربي مطلوب"),
  description: z.string().optional(),
  sku: z.string().min(1, "رمز المنتج مطلوب"),
  barcode: z.string().optional(),
  categoryId: z.string().min(1, "الفئة مطلوبة"),
  brandId: z.string().optional(),
  unitId: z.string().min(1, "الوحدة مطلوبة"),
  costPrice: z.number().min(0, "سعر التكلفة يجب أن يكون موجباً"),
  sellingPrice: z.number().min(0, "سعر البيع يجب أن يكون موجباً"),
  minPrice: z.number().optional(),
  trackInventory: z.boolean().default(true),
  reorderLevel: z.number().default(0),
  reorderQuantity: z.number().default(0),
  taxRate: z.number().default(0),
  trackExpiry: z.boolean().default(false),
  trackSerial: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

// GET all products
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
    const categoryId = searchParams.get("categoryId");
    const isActive = searchParams.get("isActive");

    const skip = (page - 1) * limit;

    const where: any = {};

    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { nameAr: { contains: search, mode: "insensitive" } },
        { sku: { contains: search, mode: "insensitive" } },
        { barcode: { contains: search, mode: "insensitive" } },
      ];
    }

    if (categoryId) {
      where.categoryId = categoryId;
    }

    if (isActive !== null) {
      where.isActive = isActive === "true";
    }

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        include: {
          category: true,
          brand: true,
          unit: true,
          stock: {
            include: {
              warehouse: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.product.count({ where }),
    ]);

    return NextResponse.json({
      products,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Error fetching products:", error);
    return NextResponse.json(
      { error: "فشل في جلب المنتجات" },
      { status: 500 }
    );
  }
}

// POST create new product
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    // Check permission
    const hasPermission = session.user.permissions.some(
      (p) => p.resource === "products" && p.action === "create"
    );

    if (!hasPermission) {
      return NextResponse.json(
        { error: "ليس لديك صلاحية لإنشاء منتجات" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const validatedData = productSchema.parse(body);

    // Check if SKU already exists
    const existingSKU = await prisma.product.findUnique({
      where: { sku: validatedData.sku },
    });

    if (existingSKU) {
      return NextResponse.json(
        { error: "رمز المنتج موجود بالفعل" },
        { status: 400 }
      );
    }

    // Check if barcode already exists (if provided)
    if (validatedData.barcode) {
      const existingBarcode = await prisma.product.findUnique({
        where: { barcode: validatedData.barcode },
      });

      if (existingBarcode) {
        return NextResponse.json(
          { error: "الباركود موجود بالفعل" },
          { status: 400 }
        );
      }
    }

    const product = await prisma.product.create({
      data: { ...validatedData, name: validatedData.name || "" },
      include: {
        category: true,
        brand: true,
        unit: true,
      },
    });

    // Create audit log
    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "product",
        resourceId: product.id,
        newData: product as any,
      },
    });

    return NextResponse.json(product, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }

    console.error("Error creating product:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء المنتج" },
      { status: 500 }
    );
  }
}

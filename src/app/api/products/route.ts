import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, sanitizeAuditData } from "@/lib/rbac";
import { roundMoney, roundQty } from "@/lib/date-utils";
import { z } from "zod";

const productUnitInputSchema = z.object({
  unitId: z.string().min(1, "معرف الوحدة مطلوب"),
  conversionFactor: z.number().positive("معامل التحويل يجب أن يكون موجباً"),
  sellingPrice: z.number().min(0, "سعر البيع يجب أن يكون موجباً"),
  wholesalePrice: z.number().min(0).optional().nullable(),
  barcode: z.string().optional().nullable(),
  isDefault: z.boolean().default(false),
});

const productSchema = z.object({
  name: z.string().optional(),
  nameAr: z.string().min(1, "الاسم العربي مطلوب"),
  description: z.string().optional(),
  sku: z.string().min(1, "رمز المنتج مطلوب"),
  barcode: z.string().optional().nullable(),
  categoryId: z.string().min(1, "الفئة مطلوبة"),
  brandId: z.string().optional().nullable(),
  unitId: z.string().min(1, "الوحدة مطلوبة"),
  costPrice: z.number().min(0, "سعر التكلفة يجب أن يكون موجباً"),
  sellingPrice: z.number().min(0, "سعر البيع يجب أن يكون موجباً"),
  minPrice: z.number().min(0).optional().nullable(),
  trackInventory: z.boolean().default(true),
  reorderLevel: z.number().default(0),
  reorderQuantity: z.number().default(0),
  taxRate: z.number().default(0),
  trackExpiry: z.boolean().default(false),
  trackSerial: z.boolean().default(false),
  isActive: z.boolean().default(true),
  initialStock: z.number().min(0).optional(),
  warehouseId: z.string().optional(),
  additionalBarcodes: z.array(z.string()).optional(),
  productUnits: z.array(productUnitInputSchema).optional(),
});

// GET all products
export async function GET(request: NextRequest) {
  try {
    const { error } = await requirePermission("products", "read");
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.max(1, parseInt(searchParams.get("limit") || "20", 10));
    const search = searchParams.get("search") || "";
    const categoryId = searchParams.get("categoryId");
    const isActive = searchParams.get("isActive");

    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};

    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { nameAr: { contains: search, mode: "insensitive" } },
        { sku: { contains: search, mode: "insensitive" } },
        { barcode: { contains: search, mode: "insensitive" } },
        {
          barcodes: {
            some: { barcode: { contains: search, mode: "insensitive" } },
          },
        },
        {
          productUnits: {
            some: { barcode: { contains: search, mode: "insensitive" } },
          },
        },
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
          barcodes: true,
          productUnits: {
            include: { unit: true },
          },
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
    const { session, error } = await requirePermission("products", "create");
    if (error) return error;

    const body = await request.json();
    const validatedData = productSchema.parse(body);

    const primaryBarcode = validatedData.barcode?.trim() || null;

    // Normalize additional barcodes and product units
    const additionalBarcodes = Array.from(
      new Set(
        (validatedData.additionalBarcodes || [])
          .map((b) => b.trim())
          .filter((b) => b.length > 0 && b !== primaryBarcode)
      )
    );

    const normalizedUnits = (validatedData.productUnits || []).map((pu) => ({
      unitId: pu.unitId,
      conversionFactor: pu.conversionFactor,
      sellingPrice: pu.sellingPrice,
      wholesalePrice: pu.wholesalePrice ?? null,
      barcode: pu.barcode?.trim() || null,
      isDefault: Boolean(pu.isDefault),
    }));

    const seenUnitIds = new Set<string>();
    for (const pu of normalizedUnits) {
      if (seenUnitIds.has(pu.unitId)) {
        return NextResponse.json(
          { error: "لا يمكن تكرار نفس الوحدة للمنتج الواحد" },
          { status: 400 }
        );
      }
      seenUnitIds.add(pu.unitId);
    }

    // Collect all barcodes submitted for collision detection
    const allSubmittedBarcodes: string[] = [];
    if (primaryBarcode) allSubmittedBarcodes.push(primaryBarcode);
    allSubmittedBarcodes.push(...additionalBarcodes);
    for (const pu of normalizedUnits) {
      if (pu.barcode) {
        if (allSubmittedBarcodes.includes(pu.barcode)) {
          return NextResponse.json(
            { error: `الباركود مكرر داخل نفس المنتج: ${pu.barcode}` },
            { status: 400 }
          );
        }
        allSubmittedBarcodes.push(pu.barcode);
      }
    }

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

    if (allSubmittedBarcodes.length > 0) {
      const [dupMain, dupExtra, dupUnit] = await Promise.all([
        prisma.product.findFirst({
          where: { barcode: { in: allSubmittedBarcodes } },
          select: { barcode: true },
        }),
        prisma.productBarcode.findFirst({
          where: { barcode: { in: allSubmittedBarcodes } },
          select: { barcode: true },
        }),
        prisma.productUnit.findFirst({
          where: { barcode: { in: allSubmittedBarcodes } },
          select: { barcode: true },
        }),
      ]);

      const collided = dupMain?.barcode || dupExtra?.barcode || dupUnit?.barcode;
      if (collided) {
        return NextResponse.json(
          { error: `الباركود موجود بالفعل: ${collided}` },
          { status: 400 }
        );
      }
    }

    const {
      initialStock,
      warehouseId,
      additionalBarcodes: _ignoredBarcodes,
      productUnits: _ignoredUnits,
      ...productData
    } = validatedData;

    const product = await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          ...productData,
          name: productData.name?.trim() || productData.nameAr,
          barcode: primaryBarcode,
          brandId: productData.brandId || null,
          minPrice: productData.minPrice ?? null,
        },
      });

      if (additionalBarcodes.length > 0) {
        await tx.productBarcode.createMany({
          data: additionalBarcodes.map((barcode) => ({
            productId: created.id,
            barcode,
            isPrimary: false,
          })),
        });
      }

      if (normalizedUnits.length > 0) {
        await tx.productUnit.createMany({
          data: normalizedUnits.map((pu) => ({
            productId: created.id,
            unitId: pu.unitId,
            conversionFactor: pu.conversionFactor,
            sellingPrice: pu.sellingPrice,
            wholesalePrice: pu.wholesalePrice,
            barcode: pu.barcode,
            isDefault: pu.isDefault,
          })),
        });
      }

      if (initialStock && initialStock > 0) {
        let targetWarehouse = warehouseId
          ? await tx.warehouse.findUnique({ where: { id: warehouseId } })
          : await tx.warehouse.findFirst({
              where: { isDefault: true, isActive: true },
            });
        if (!targetWarehouse) {
          targetWarehouse = await tx.warehouse.findFirst({
            where: { isActive: true },
          });
        }

        if (targetWarehouse) {
          const qty = roundQty(initialStock);
          const avgCost = roundMoney(
            created.costPrice ? Number(created.costPrice) : 0
          );
          const totalValue = roundMoney(qty * avgCost);

          const stock = await tx.stock.create({
            data: {
              productId: created.id,
              warehouseId: targetWarehouse.id,
              quantity: qty,
              reservedQuantity: 0,
              availableQuantity: qty,
              avgCost,
              totalValue,
            },
          });

          await tx.stockBatch.create({
            data: {
              stockId: stock.id,
              quantity: qty,
              costPrice: avgCost,
            },
          });

          await tx.stockMovement.create({
            data: {
              productId: created.id,
              warehouseId: targetWarehouse.id,
              movementType: "OPENING_BALANCE",
              quantity: qty,
              quantityBefore: 0,
              quantityAfter: qty,
              unitCost: avgCost,
              totalCost: totalValue,
              referenceType: "opening_balance",
              referenceId: created.id,
              notes: "رصيد افتتاحي عند إنشاء المنتج",
              userId: session.user.id,
            },
          });
        }
      }

      return tx.product.findUniqueOrThrow({
        where: { id: created.id },
        include: {
          category: true,
          brand: true,
          unit: true,
          barcodes: true,
          productUnits: {
            include: { unit: true },
          },
          stock: {
            include: {
              warehouse: true,
            },
          },
        },
      });
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "product",
        resourceId: product.id,
        newData: sanitizeAuditData(product),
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

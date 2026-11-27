import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, sanitizeAuditData } from "@/lib/rbac";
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
  additionalBarcodes: z.array(z.string()).optional(),
  productUnits: z.array(productUnitInputSchema).optional(),
});

// GET single product
export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { error } = await requirePermission("products", "read");
    if (error) return error;

    const product = await prisma.product.findUnique({
      where: { id: params.id },
      include: {
        category: true,
        brand: true,
        unit: true,
        stock: {
          include: {
            warehouse: true,
          },
        },
        barcodes: true,
        productUnits: {
          include: { unit: true },
        },
      },
    });

    if (!product) {
      return NextResponse.json({ error: "المنتج غير موجود" }, { status: 404 });
    }

    return NextResponse.json(product);
  } catch (error) {
    console.error("Error fetching product:", error);
    return NextResponse.json(
      { error: "فشل في جلب المنتج" },
      { status: 500 }
    );
  }
}

// PUT update product
export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requirePermission("products", "update");
    if (error) return error;

    const existingProduct = await prisma.product.findUnique({
      where: { id: params.id },
      include: {
        barcodes: true,
        productUnits: true,
      },
    });

    if (!existingProduct) {
      return NextResponse.json({ error: "المنتج غير موجود" }, { status: 404 });
    }

    const body = await request.json();
    const validatedData = productSchema.parse(body);

    // Check SKU uniqueness
    if (validatedData.sku !== existingProduct.sku) {
      const existingSKU = await prisma.product.findUnique({
        where: { sku: validatedData.sku },
      });

      if (existingSKU) {
        return NextResponse.json(
          { error: "رمز المنتج موجود بالفعل" },
          { status: 400 }
        );
      }
    }

    const primaryBarcode = validatedData.barcode?.trim() || null;

    const additionalBarcodes =
      validatedData.additionalBarcodes !== undefined
        ? Array.from(
            new Set(
              validatedData.additionalBarcodes
                .map((b) => b.trim())
                .filter((b) => b.length > 0 && b !== primaryBarcode)
            )
          )
        : undefined;

    const normalizedUnits =
      validatedData.productUnits !== undefined
        ? validatedData.productUnits.map((pu) => ({
            unitId: pu.unitId,
            conversionFactor: pu.conversionFactor,
            sellingPrice: pu.sellingPrice,
            wholesalePrice: pu.wholesalePrice ?? null,
            barcode: pu.barcode?.trim() || null,
            isDefault: Boolean(pu.isDefault),
          }))
        : undefined;

    if (normalizedUnits) {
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
    }

    // Collect barcodes for internal & cross-product collision check
    const allSubmittedBarcodes: string[] = [];
    if (primaryBarcode) allSubmittedBarcodes.push(primaryBarcode);
    if (additionalBarcodes) {
      allSubmittedBarcodes.push(...additionalBarcodes);
    } else {
      for (const eb of existingProduct.barcodes) {
        if (eb.barcode && !allSubmittedBarcodes.includes(eb.barcode)) {
          allSubmittedBarcodes.push(eb.barcode);
        }
      }
    }

    const unitsToCheck = normalizedUnits ?? existingProduct.productUnits;
    for (const pu of unitsToCheck) {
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

    if (allSubmittedBarcodes.length > 0) {
      const [dupMain, dupExtra, dupUnit] = await Promise.all([
        prisma.product.findFirst({
          where: {
            barcode: { in: allSubmittedBarcodes },
            NOT: { id: params.id },
          },
          select: { barcode: true },
        }),
        prisma.productBarcode.findFirst({
          where: {
            barcode: { in: allSubmittedBarcodes },
            NOT: { productId: params.id },
          },
          select: { barcode: true },
        }),
        prisma.productUnit.findFirst({
          where: {
            barcode: { in: allSubmittedBarcodes },
            NOT: { productId: params.id },
          },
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
      additionalBarcodes: _ignoredBarcodes,
      productUnits: _ignoredUnits,
      ...productFields
    } = validatedData;

    const product = await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: params.id },
        data: {
          ...productFields,
          name: productFields.name?.trim() || productFields.nameAr,
          barcode: primaryBarcode,
          brandId: productFields.brandId || null,
          minPrice: productFields.minPrice ?? null,
        },
      });

      if (additionalBarcodes !== undefined) {
        await tx.productBarcode.deleteMany({
          where: { productId: params.id },
        });
        if (additionalBarcodes.length > 0) {
          await tx.productBarcode.createMany({
            data: additionalBarcodes.map((barcode) => ({
              productId: params.id,
              barcode,
              isPrimary: false,
            })),
          });
        }
      }

      if (normalizedUnits !== undefined) {
        await tx.productUnit.deleteMany({
          where: { productId: params.id },
        });
        if (normalizedUnits.length > 0) {
          await tx.productUnit.createMany({
            data: normalizedUnits.map((pu) => ({
              productId: params.id,
              unitId: pu.unitId,
              conversionFactor: pu.conversionFactor,
              sellingPrice: pu.sellingPrice,
              wholesalePrice: pu.wholesalePrice,
              barcode: pu.barcode,
              isDefault: pu.isDefault,
            })),
          });
        }
      }

      return tx.product.findUniqueOrThrow({
        where: { id: params.id },
        include: {
          category: true,
          brand: true,
          unit: true,
          barcodes: true,
          productUnits: {
            include: { unit: true },
          },
          stock: {
            include: { warehouse: true },
          },
        },
      });
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "update",
        resource: "product",
        resourceId: product.id,
        oldData: sanitizeAuditData(existingProduct),
        newData: sanitizeAuditData(product),
      },
    });

    return NextResponse.json(product);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }

    console.error("Error updating product:", error);
    return NextResponse.json(
      { error: "فشل في تعديل المنتج" },
      { status: 500 }
    );
  }
}

// DELETE product
export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requirePermission("products", "delete");
    if (error) return error;

    const product = await prisma.product.findUnique({
      where: { id: params.id },
    });

    if (!product) {
      return NextResponse.json({ error: "المنتج غير موجود" }, { status: 404 });
    }

    // Check if product has transactions, movements, or active stock
    const [
      hasSales,
      hasPurchases,
      hasSaleReturns,
      hasPurchaseReturns,
      hasMovements,
      positiveStocks,
    ] = await Promise.all([
      prisma.saleItem.count({ where: { productId: params.id } }),
      prisma.purchaseItem.count({ where: { productId: params.id } }),
      prisma.saleReturnItem.count({ where: { productId: params.id } }),
      prisma.purchaseReturnItem.count({ where: { productId: params.id } }),
      prisma.stockMovement.count({ where: { productId: params.id } }),
      prisma.stock.count({
        where: { productId: params.id, quantity: { gt: 0 } },
      }),
    ]);

    if (
      hasSales > 0 ||
      hasPurchases > 0 ||
      hasSaleReturns > 0 ||
      hasPurchaseReturns > 0 ||
      hasMovements > 0 ||
      positiveStocks > 0
    ) {
      // Soft delete - deactivate instead of violating foreign key constraints
      const updatedProduct = await prisma.product.update({
        where: { id: params.id },
        data: { isActive: false },
      });

      await prisma.auditLog.create({
        data: {
          userId: session.user.id,
          action: "delete",
          resource: "product",
          resourceId: product.id,
          oldData: sanitizeAuditData(product),
        },
      });

      return NextResponse.json({
        message: "تم إلغاء تفعيل المنتج لوجود معاملات أو أرصدة مرتبطة به",
        product: updatedProduct,
      });
    }

    // Remove empty (zero-quantity) stock rows, barcodes, and units before hard deleting product
    await prisma.$transaction(async (tx) => {
      await tx.stock.deleteMany({ where: { productId: params.id } });
      await tx.productBarcode.deleteMany({ where: { productId: params.id } });
      await tx.productUnit.deleteMany({ where: { productId: params.id } });
      await tx.product.delete({ where: { id: params.id } });
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "delete",
        resource: "product",
        resourceId: product.id,
        oldData: sanitizeAuditData(product),
      },
    });

    return NextResponse.json({ message: "تم حذف المنتج بنجاح" });
  } catch (error) {
    console.error("Error deleting product:", error);
    return NextResponse.json(
      { error: "فشل في حذف المنتج" },
      { status: 500 }
    );
  }
}

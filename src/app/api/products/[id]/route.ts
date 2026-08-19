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

// GET single product
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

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
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const hasPermission = session.user.permissions.some(
      (p) => p.resource === "products" && p.action === "update"
    );

    if (!hasPermission) {
      return NextResponse.json(
        { error: "ليس لديك صلاحية لتعديل المنتجات" },
        { status: 403 }
      );
    }

    const existingProduct = await prisma.product.findUnique({
      where: { id: params.id },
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

    // Check barcode uniqueness
    if (
      validatedData.barcode &&
      validatedData.barcode !== existingProduct.barcode
    ) {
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

    const product = await prisma.product.update({
      where: { id: params.id },
      data: validatedData,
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
        action: "update",
        resource: "product",
        resourceId: product.id,
        oldData: existingProduct as any,
        newData: product as any,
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
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const hasPermission = session.user.permissions.some(
      (p) => p.resource === "products" && p.action === "delete"
    );

    if (!hasPermission) {
      return NextResponse.json(
        { error: "ليس لديك صلاحية لحذف المنتجات" },
        { status: 403 }
      );
    }

    const product = await prisma.product.findUnique({
      where: { id: params.id },
    });

    if (!product) {
      return NextResponse.json({ error: "المنتج غير موجود" }, { status: 404 });
    }

    // Check if product has transactions
    const hasSales = await prisma.saleItem.count({
      where: { productId: params.id },
    });

    const hasPurchases = await prisma.purchaseItem.count({
      where: { productId: params.id },
    });

    if (hasSales > 0 || hasPurchases > 0) {
      // Soft delete - just deactivate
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
          oldData: product as any,
        },
      });

      return NextResponse.json({
        message: "تم إلغاء تفعيل المنتج (لديه معاملات سابقة)",
        product: updatedProduct,
      });
    }

    // Hard delete if no transactions
    await prisma.product.delete({
      where: { id: params.id },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "delete",
        resource: "product",
        resourceId: product.id,
        oldData: product as any,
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

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// GET inventory report
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const warehouseId = searchParams.get("warehouseId");

    const where: any = {};
    if (warehouseId) where.warehouseId = warehouseId;

    // Get all stock with product details
    const stock = await prisma.stock.findMany({
      where,
      include: {
        product: {
          include: {
            category: true,
            brand: true,
            unit: true,
          },
        },
        warehouse: true,
      },
    });

    // Calculate inventory metrics
    let totalValue = 0;
    let totalProducts = stock.length;
    let lowStockCount = 0;
    let outOfStockCount = 0;

    const inventoryByCategory: { [key: string]: any } = {};

    stock.forEach((item) => {
      const qty = Number(item.quantity);
      const value = Number(item.totalValue);
      totalValue += value;

      if (qty === 0) {
        outOfStockCount++;
      } else if (qty <= item.product.reorderLevel) {
        lowStockCount++;
      }

      // Group by category
      const categoryId = item.product.category.id;
      const categoryName = item.product.category.nameAr;

      if (!inventoryByCategory[categoryId]) {
        inventoryByCategory[categoryId] = {
          categoryName,
          totalValue: 0,
          totalProducts: 0,
          totalQuantity: 0,
        };
      }

      inventoryByCategory[categoryId].totalValue += value;
      inventoryByCategory[categoryId].totalProducts += 1;
      inventoryByCategory[categoryId].totalQuantity += qty;
    });

    // Get low stock items
    const lowStockItems = stock
      .filter((s) => {
        const qty = Number(s.quantity);
        return qty > 0 && qty <= s.product.reorderLevel;
      })
      .map((s) => ({
        productId: s.product.id,
        productName: s.product.nameAr,
        sku: s.product.sku,
        currentQuantity: Number(s.quantity),
        reorderLevel: s.product.reorderLevel,
        reorderQuantity: s.product.reorderQuantity,
        warehouseName: s.warehouse.nameAr,
      }))
      .slice(0, 20);

    // Get out of stock items
    const outOfStockItems = stock
      .filter((s) => Number(s.quantity) === 0)
      .map((s) => ({
        productId: s.product.id,
        productName: s.product.nameAr,
        sku: s.product.sku,
        warehouseName: s.warehouse.nameAr,
      }))
      .slice(0, 20);

    return NextResponse.json({
      summary: {
        totalValue,
        totalProducts,
        lowStockCount,
        outOfStockCount,
      },
      inventoryByCategory: Object.values(inventoryByCategory),
      lowStockItems,
      outOfStockItems,
    });
  } catch (error) {
    console.error("Error generating inventory report:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء تقرير المخزون" },
      { status: 500 }
    );
  }
}

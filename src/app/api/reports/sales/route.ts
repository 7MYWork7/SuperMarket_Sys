import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import {
  getLocalDateString,
  parseStartOfDay,
  parseEndOfDay,
} from "@/lib/date-utils";

// GET sales report
export async function GET(request: NextRequest) {
  try {
    const { error } = await requirePermission("reports", "read");
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const customerId = searchParams.get("customerId");
    const warehouseId = searchParams.get("warehouseId");

    if (!startDate || !endDate) {
      return NextResponse.json(
        { error: "تاريخ البداية والنهاية مطلوبان" },
        { status: 400 }
      );
    }

    const where: any = {
      saleDate: {
        gte: parseStartOfDay(startDate),
        lte: parseEndOfDay(endDate),
      },
      status: "COMPLETED",
    };

    if (customerId) where.customerId = customerId;
    if (warehouseId) where.warehouseId = warehouseId;

    // Get sales summary
    const salesSummary = await prisma.sale.aggregate({
      where,
      _sum: {
        subtotal: true,
        discount: true,
        taxAmount: true,
        total: true,
      },
      _count: true,
    });

    // Get sales by payment method
    const salesByPaymentMethod = await prisma.sale.groupBy({
      by: ["paymentMethod"],
      where,
      _sum: {
        total: true,
      },
      _count: true,
    });

    // Get top products
    const topProducts = await prisma.saleItem.groupBy({
      by: ["productId"],
      where: {
        sale: where,
      },
      _sum: {
        quantity: true,
        total: true,
      },
      orderBy: {
        _sum: {
          total: "desc",
        },
      },
      take: 10,
    });

    // Get product details for top products
    const productIds = topProducts.map((p) => p.productId);
    const products = await prisma.product.findMany({
      where: { id: { in: productIds } },
      select: {
        id: true,
        nameAr: true,
        name: true,
      },
    });

    const topProductsWithNames = topProducts.map((tp) => {
      const product = products.find((p) => p.id === tp.productId);
      return {
        productId: tp.productId,
        productName: product?.nameAr || "",
        quantity: tp._sum.quantity || 0,
        total: tp._sum.total || 0,
      };
    });

    // Get daily sales
    const sales = await prisma.sale.findMany({
      where,
      select: {
        saleDate: true,
        total: true,
      },
      orderBy: {
        saleDate: "asc",
      },
    });

    // Group by local day
    const dailySales: { [key: string]: number } = {};
    sales.forEach((sale) => {
      const date = getLocalDateString(new Date(sale.saleDate));
      dailySales[date] = (dailySales[date] || 0) + Number(sale.total);
    });

    return NextResponse.json({
      summary: {
        totalSales: salesSummary._sum.total || 0,
        totalOrders: salesSummary._count,
        totalDiscount: salesSummary._sum.discount || 0,
        totalTax: salesSummary._sum.taxAmount || 0,
        subtotal: salesSummary._sum.subtotal || 0,
      },
      salesByPaymentMethod,
      topProducts: topProductsWithNames,
      dailySales,
    });
  } catch (error) {
    console.error("Error generating sales report:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء تقرير المبيعات" },
      { status: 500 }
    );
  }
}

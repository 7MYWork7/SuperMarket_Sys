import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { roundMoney, roundQty } from "@/lib/date-utils";

export async function GET(request: NextRequest) {
  try {
    const { error } = await requirePermission("reports", "read");
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const daysParam = parseInt(searchParams.get("days") || "30", 10);
    const days = Number.isFinite(daysParam) && daysParam > 0 ? daysParam : 30;
    const warehouseId = searchParams.get("warehouseId")?.trim() || "";
    const categoryId = searchParams.get("categoryId")?.trim() || "";
    const maxQtySoldParam = Number(searchParams.get("maxQtySold") || "0");
    const maxQtySold =
      Number.isFinite(maxQtySoldParam) && maxQtySoldParam >= 0
        ? maxQtySoldParam
        : 0;

    const now = new Date();
    const sinceDate = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

    const [stocks, movementStats] = await Promise.all([
      prisma.stock.findMany({
        where: {
          quantity: { gt: 0 },
          ...(warehouseId ? { warehouseId } : {}),
          product: {
            isActive: true,
            trackInventory: true,
            ...(categoryId ? { categoryId } : {}),
          },
        },
        include: {
          product: {
            include: {
              category: { select: { id: true, nameAr: true } },
              unit: { select: { id: true, nameAr: true } },
            },
          },
          warehouse: { select: { id: true, nameAr: true } },
        },
      }),
      prisma.$queryRaw<
        Array<{
          productId: string;
          warehouseId: string;
          lastSaleDate: Date | null;
          soldInPeriod: number | string;
        }>
      >`
        SELECT
          "productId",
          "warehouseId",
          MAX("createdAt") AS "lastSaleDate",
          COALESCE(SUM(CASE WHEN "createdAt" >= ${sinceDate} THEN ABS(quantity) ELSE 0 END), 0) AS "soldInPeriod"
        FROM "StockMovement"
        WHERE "movementType" = 'SALE'
        GROUP BY "productId", "warehouseId"
      `,
    ]);

    const statMap = new Map<
      string,
      { lastSaleDate: Date | null; soldInPeriod: number }
    >();
    for (const row of movementStats) {
      statMap.set(`${row.productId}:${row.warehouseId}`, {
        lastSaleDate: row.lastSaleDate,
        soldInPeriod: roundQty(Number(row.soldInPeriod || 0)),
      });
    }

    const items = stocks
      .map((s) => {
        const stat = statMap.get(`${s.productId}:${s.warehouseId}`);
        const soldInPeriod = stat ? stat.soldInPeriod : 0;
        const lastSaleDate = stat?.lastSaleDate || null;
        const daysSinceLastSale = lastSaleDate
          ? Math.floor(
              (now.getTime() - new Date(lastSaleDate).getTime()) /
                (1000 * 60 * 60 * 24)
            )
          : null;
        const quantity = roundQty(Number(s.quantity));
        const stockValue = roundMoney(Number(s.totalValue));

        return {
          stockId: s.id,
          productId: s.productId,
          warehouseId: s.warehouseId,
          productNameAr: s.product.nameAr,
          sku: s.product.sku,
          barcode: s.product.barcode,
          categoryNameAr: s.product.category.nameAr,
          unitNameAr: s.product.unit.nameAr,
          warehouseNameAr: s.warehouse.nameAr,
          quantity,
          avgCost: roundMoney(Number(s.avgCost)),
          sellingPrice: roundMoney(Number(s.product.sellingPrice)),
          stockValue,
          soldInPeriod,
          lastSaleDate,
          daysSinceLastSale,
        };
      })
      .filter((item) => item.soldInPeriod <= maxQtySold)
      .sort((a, b) => b.stockValue - a.stockValue);

    const totalStagnantValue = roundMoney(
      items.reduce((sum, i) => sum + i.stockValue, 0)
    );
    const totalUnits = roundQty(items.reduce((sum, i) => sum + i.quantity, 0));

    return NextResponse.json({
      summary: {
        stagnantCount: items.length,
        totalStagnantValue,
        totalUnits,
        days,
        maxQtySold,
      },
      items,
    });
  } catch (error) {
    console.error("Error generating stagnant products report:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء تقرير الأصناف الراكدة" },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import {
  parseStartOfDay,
  parseEndOfDay,
  roundMoney,
} from "@/lib/date-utils";

// GET profit report (excludes tax from revenue/profit, deducts returns & damage losses, includes other income)
export async function GET(request: NextRequest) {
  try {
    const { error } = await requirePermission("reports", "read");
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    if (!startDate || !endDate) {
      return NextResponse.json(
        { error: "تاريخ البداية والنهاية مطلوبان" },
        { status: 400 }
      );
    }

    const dateFilter = {
      gte: parseStartOfDay(startDate),
      lte: parseEndOfDay(endDate),
    };

    const [sales, saleReturns, expensesAgg, incomesAgg, damageMovementsAgg] =
      await Promise.all([
        prisma.sale.findMany({
          where: {
            saleDate: dateFilter,
            status: { in: ["COMPLETED", "RETURNED"] },
          },
          include: {
            items: {
              select: {
                productId: true,
                quantity: true,
                unitPrice: true,
                costPrice: true,
                taxAmount: true,
                total: true,
                product: {
                  select: {
                    category: {
                      select: { id: true, nameAr: true },
                    },
                  },
                },
              },
            },
          },
        }),
        prisma.saleReturn.findMany({
          where: {
            returnDate: dateFilter,
          },
          include: {
            sale: {
              select: {
                items: {
                  select: {
                    productId: true,
                    quantity: true,
                    costPrice: true,
                  },
                },
              },
            },
            items: {
              select: {
                productId: true,
                quantity: true,
                unitPrice: true,
                taxAmount: true,
                total: true,
                product: {
                  select: {
                    costPrice: true,
                    category: {
                      select: { id: true, nameAr: true },
                    },
                  },
                },
              },
            },
          },
        }),
        prisma.expense.aggregate({
          where: { expenseDate: dateFilter },
          _sum: { amount: true },
        }),
        prisma.income.aggregate({
          where: { incomeDate: dateFilter },
          _sum: { amount: true },
        }),
        prisma.stockMovement.aggregate({
          where: {
            movementType: { in: ["DAMAGE", "EXPIRED"] },
            createdAt: dateFilter,
          },
          _sum: { totalCost: true },
        }),
      ]);

    let grossSalesExTax = 0;
    let totalTaxCollected = 0;
    let salesCost = 0;

    const profitByCategory: Record<
      string,
      { categoryName: string; profit: number }
    > = {};

    for (const sale of sales) {
      grossSalesExTax += Math.max(
        0,
        Number(sale.subtotal) - Number(sale.discount)
      );
      totalTaxCollected += Number(sale.taxAmount);

      for (const item of sale.items) {
        const qty = Number(item.quantity);
        const itemCost = Number(item.costPrice) * qty;
        const itemNetRevenueExTax = Math.max(
          0,
          Number(item.total) - Number(item.taxAmount)
        );
        salesCost += itemCost;

        const categoryId = item.product.category.id;
        const categoryName = item.product.category.nameAr;
        if (!profitByCategory[categoryId]) {
          profitByCategory[categoryId] = { categoryName, profit: 0 };
        }
        profitByCategory[categoryId].profit += itemNetRevenueExTax - itemCost;
      }
    }

    let totalReturns = 0;
    let returnedCost = 0;
    let returnedTax = 0;

    for (const ret of saleReturns) {
      totalReturns += Number(ret.subtotal);
      returnedTax += Number(ret.taxAmount);

      const saleCostLookup = new Map<string, number>();
      for (const sItem of ret.sale.items) {
        saleCostLookup.set(sItem.productId, Number(sItem.costPrice));
      }

      for (const rItem of ret.items) {
        const qty = Number(rItem.quantity);
        const unitCost =
          saleCostLookup.get(rItem.productId) ??
          Number(rItem.product.costPrice);
        const itemReturnCost = unitCost * qty;
        const itemReturnNetExTax = Math.max(
          0,
          Number(rItem.total) - Number(rItem.taxAmount)
        );
        returnedCost += itemReturnCost;

        const categoryId = rItem.product.category.id;
        const categoryName = rItem.product.category.nameAr;
        if (!profitByCategory[categoryId]) {
          profitByCategory[categoryId] = { categoryName, profit: 0 };
        }
        profitByCategory[categoryId].profit -=
          itemReturnNetExTax - itemReturnCost;
      }
    }

    const totalRevenue = roundMoney(Math.max(0, grossSalesExTax - totalReturns));
    const totalCost = roundMoney(Math.max(0, salesCost - returnedCost));
    const grossProfit = roundMoney(totalRevenue - totalCost);
    const totalIncome = roundMoney(Number(incomesAgg._sum.amount || 0));
    const totalExpenses = roundMoney(Number(expensesAgg._sum.amount || 0));
    const totalDamageLoss = roundMoney(
      Number(damageMovementsAgg._sum.totalCost || 0)
    );
    const netProfit = roundMoney(
      grossProfit + totalIncome - totalExpenses - totalDamageLoss
    );
    const profitMargin =
      totalRevenue > 0 ? ((grossProfit / totalRevenue) * 100).toFixed(2) : "0.00";

    return NextResponse.json({
      summary: {
        totalRevenue,
        grossSalesExTax: roundMoney(grossSalesExTax),
        totalReturns: roundMoney(totalReturns),
        totalTaxCollected: roundMoney(Math.max(0, totalTaxCollected - returnedTax)),
        totalCost,
        grossProfit,
        totalIncome,
        totalExpenses,
        totalDamageLoss,
        netProfit,
        profitMargin,
        totalSales: sales.length,
        totalReturnCount: saleReturns.length,
      },
      profitByCategory: Object.values(profitByCategory).map((c) => ({
        categoryName: c.categoryName,
        profit: roundMoney(c.profit),
      })),
    });
  } catch (error) {
    console.error("Error generating profit report:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء تقرير الأرباح" },
      { status: 500 }
    );
  }
}

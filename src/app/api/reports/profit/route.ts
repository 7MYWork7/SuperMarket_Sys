import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// GET profit report
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    if (!startDate || !endDate) {
      return NextResponse.json(
        { error: "تاريخ البداية والنهاية مطلوبان" },
        { status: 400 }
      );
    }

    const endDateObj = new Date(endDate);
    endDateObj.setHours(23, 59, 59, 999);

    const dateFilter = {
      gte: new Date(startDate),
      lte: endDateObj,
    };

    // Get sales data with cost
    const sales = await prisma.sale.findMany({
      where: {
        saleDate: dateFilter,
        status: "COMPLETED",
      },
      include: {
        items: {
          select: {
            quantity: true,
            unitPrice: true,
            costPrice: true,
            total: true,
          },
        },
      },
    });

    // Calculate profit
    let totalRevenue = 0;
    let totalCost = 0;
    let totalProfit = 0;

    sales.forEach((sale) => {
      const saleRevenue = Number(sale.total);
      let saleCost = 0;

      sale.items.forEach((item) => {
        saleCost += Number(item.costPrice) * Number(item.quantity);
      });

      totalRevenue += saleRevenue;
      totalCost += saleCost;
      totalProfit += saleRevenue - saleCost;
    });

    // Get expenses
    const expenses = await prisma.expense.aggregate({
      where: {
        expenseDate: dateFilter,
      },
      _sum: {
        amount: true,
      },
    });

    const totalExpenses = Number(expenses._sum.amount || 0);
    const netProfit = totalProfit - totalExpenses;
    const profitMargin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;

    // Get profit by product category
    const salesWithCategories = await prisma.saleItem.findMany({
      where: {
        sale: {
          saleDate: dateFilter,
          status: "COMPLETED",
        },
      },
      include: {
        product: {
          select: {
            category: {
              select: {
                id: true,
                nameAr: true,
              },
            },
          },
        },
      },
    });

    const profitByCategory: { [key: string]: { categoryName: string; profit: number } } = {};

    salesWithCategories.forEach((item) => {
      const categoryId = item.product.category.id;
      const categoryName = item.product.category.nameAr;
      const itemProfit =
        (Number(item.unitPrice) - Number(item.costPrice)) * Number(item.quantity);

      if (!profitByCategory[categoryId]) {
        profitByCategory[categoryId] = {
          categoryName,
          profit: 0,
        };
      }

      profitByCategory[categoryId].profit += itemProfit;
    });

    return NextResponse.json({
      summary: {
        totalRevenue,
        totalCost,
        grossProfit: totalProfit,
        totalExpenses,
        netProfit,
        profitMargin: profitMargin.toFixed(2),
        totalSales: sales.length,
      },
      profitByCategory: Object.values(profitByCategory),
    });
  } catch (error) {
    console.error("Error generating profit report:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء تقرير الأرباح" },
      { status: 500 }
    );
  }
}

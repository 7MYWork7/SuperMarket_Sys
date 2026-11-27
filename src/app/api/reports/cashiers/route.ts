import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { parseStartOfDay, parseEndOfDay, roundMoney } from "@/lib/date-utils";

const ARABIC_WEEKDAYS = [
  "الأحد",
  "الإثنين",
  "الثلاثاء",
  "الأربعاء",
  "الخميس",
  "الجمعة",
  "السبت",
];

export async function GET(request: NextRequest) {
  try {
    const { error } = await requirePermission("reports", "read");
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const now = new Date();
    const defaultStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const startDateParam = searchParams.get("startDate");
    const endDateParam = searchParams.get("endDate");

    const startDate = startDateParam
      ? parseStartOfDay(startDateParam)
      : parseStartOfDay(
          `${defaultStart.getFullYear()}-${String(defaultStart.getMonth() + 1).padStart(2, "0")}-${String(defaultStart.getDate()).padStart(2, "0")}`
        );
    const endDate = endDateParam ? parseEndOfDay(endDateParam) : now;

    const [sales, saleReturns, registers] = await Promise.all([
      prisma.sale.findMany({
        where: {
          saleDate: { gte: startDate, lte: endDate },
          status: { in: ["COMPLETED", "RETURNED"] },
        },
        select: {
          id: true,
          userId: true,
          saleDate: true,
          subtotal: true,
          discount: true,
          taxAmount: true,
          total: true,
          user: {
            select: { id: true, fullName: true, username: true },
          },
        },
      }),
      prisma.saleReturn.findMany({
        where: {
          returnDate: { gte: startDate, lte: endDate },
        },
        select: {
          id: true,
          userId: true,
          total: true,
          sale: { select: { userId: true } },
        },
      }),
      prisma.cashRegister.findMany({
        where: {
          openedAt: { gte: startDate, lte: endDate },
        },
        select: {
          id: true,
          userId: true,
          status: true,
          difference: true,
          user: {
            select: { id: true, fullName: true, username: true },
          },
        },
      }),
    ]);

    const cashierMap = new Map<
      string,
      {
        userId: string;
        fullName: string;
        username: string;
        ordersCount: number;
        grossSales: number;
        totalDiscounts: number;
        totalTax: number;
        returnsCount: number;
        totalReturns: number;
        shiftsCount: number;
        totalDifference: number;
      }
    >();

    const ensureCashier = (
      userId: string,
      fullName: string,
      username: string
    ) => {
      let entry = cashierMap.get(userId);
      if (!entry) {
        entry = {
          userId,
          fullName,
          username,
          ordersCount: 0,
          grossSales: 0,
          totalDiscounts: 0,
          totalTax: 0,
          returnsCount: 0,
          totalReturns: 0,
          shiftsCount: 0,
          totalDifference: 0,
        };
        cashierMap.set(userId, entry);
      }
      return entry;
    };

    const hourlyStats = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      label: `${String(hour).padStart(2, "0")}:00`,
      ordersCount: 0,
      totalSales: 0,
    }));

    const weekdayStats = ARABIC_WEEKDAYS.map((dayName, dayIndex) => ({
      dayIndex,
      dayName,
      ordersCount: 0,
      totalSales: 0,
    }));

    for (const sale of sales) {
      const entry = ensureCashier(
        sale.userId,
        sale.user.fullName,
        sale.user.username
      );
      const total = Number(sale.total);
      const discount = Number(sale.discount);
      const tax = Number(sale.taxAmount);

      entry.ordersCount++;
      entry.grossSales = roundMoney(entry.grossSales + total);
      entry.totalDiscounts = roundMoney(entry.totalDiscounts + discount);
      entry.totalTax = roundMoney(entry.totalTax + tax);

      const d = new Date(sale.saleDate);
      const h = d.getHours();
      hourlyStats[h].ordersCount++;
      hourlyStats[h].totalSales = roundMoney(hourlyStats[h].totalSales + total);

      const wd = d.getDay();
      weekdayStats[wd].ordersCount++;
      weekdayStats[wd].totalSales = roundMoney(
        weekdayStats[wd].totalSales + total
      );
    }

    for (const ret of saleReturns) {
      const targetUserId = ret.userId || ret.sale.userId;
      const entry = cashierMap.get(targetUserId);
      if (entry) {
        entry.returnsCount++;
        entry.totalReturns = roundMoney(entry.totalReturns + Number(ret.total));
      }
    }

    for (const reg of registers) {
      const entry = ensureCashier(
        reg.userId,
        reg.user.fullName,
        reg.user.username
      );
      entry.shiftsCount++;
      if (reg.difference !== null) {
        entry.totalDifference = roundMoney(
          entry.totalDifference + Number(reg.difference)
        );
      }
    }

    const cashiers = Array.from(cashierMap.values())
      .map((c) => {
        const netSales = roundMoney(c.grossSales - c.totalReturns);
        const avgTicket =
          c.ordersCount > 0 ? roundMoney(c.grossSales / c.ordersCount) : 0;
        return {
          ...c,
          netSales,
          avgTicket,
        };
      })
      .sort((a, b) => b.netSales - a.netSales);

    const peakHour = hourlyStats.reduce(
      (best, cur) => (cur.totalSales > best.totalSales ? cur : best),
      hourlyStats[0]
    );

    const totalOrders = cashiers.reduce((s, c) => s + c.ordersCount, 0);
    const totalNetSales = roundMoney(
      cashiers.reduce((s, c) => s + c.netSales, 0)
    );

    return NextResponse.json({
      summary: {
        cashierCount: cashiers.length,
        totalOrders,
        totalNetSales,
        peakHourLabel: peakHour?.ordersCount > 0 ? peakHour.label : "-",
        peakHourSales: peakHour?.totalSales || 0,
      },
      cashiers,
      hourlyStats,
      weekdayStats,
    });
  } catch (error) {
    console.error("Error generating cashiers report:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء تقرير أداء الكاشير" },
      { status: 500 }
    );
  }
}

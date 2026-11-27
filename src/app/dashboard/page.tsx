import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { SAFE_USER_SELECT } from "@/lib/rbac";
import { decimalToNumber } from "@/lib/utils";
import DashboardStats from "@/components/dashboard/stats";
import RecentSales from "@/components/dashboard/recent-sales";
import SalesChart from "@/components/dashboard/sales-chart";
import TopProducts from "@/components/dashboard/top-products";
import LowStockAlert from "@/components/dashboard/low-stock-alert";
import { getLocalDateString } from "@/lib/date-utils";

export const dynamic = "force-dynamic";

const ARABIC_WEEKDAYS = [
  "الأحد",
  "الاثنين",
  "الثلاثاء",
  "الأربعاء",
  "الخميس",
  "الجمعة",
  "السبت",
];

interface LowStockRow {
  id: string;
  availableQuantity: unknown;
  productId: string;
  productName: string;
  productNameAr: string;
  reorderLevel: unknown;
  warehouseId: string;
  warehouseName: string;
  warehouseNameAr: string;
}

async function getDashboardData() {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  const startOfDay = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0
  );
  const weekStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 6,
    0,
    0,
    0,
    0
  );
  const thirtyDaysAgo = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 30,
    0,
    0,
    0,
    0
  );

  // Get today's sales
  const todaySales = await prisma.sale.aggregate({
    where: {
      saleDate: {
        gte: startOfDay,
      },
      status: "COMPLETED",
    },
    _sum: {
      total: true,
    },
    _count: true,
  });

  // Get month's sales
  const monthSales = await prisma.sale.aggregate({
    where: {
      saleDate: {
        gte: startOfMonth,
      },
      status: "COMPLETED",
    },
    _sum: {
      total: true,
    },
    _count: true,
  });

  // Get total customers
  const totalCustomers = await prisma.customer.count({
    where: { isActive: true },
  });

  // Weekly chart: last 7 days sales & purchases
  const [weeklySalesRows, weeklyPurchaseRows] = await Promise.all([
    prisma.sale.findMany({
      where: {
        saleDate: { gte: weekStart },
        status: "COMPLETED",
      },
      select: { saleDate: true, total: true },
    }),
    prisma.purchase.findMany({
      where: {
        purchaseDate: { gte: weekStart },
        status: { not: "CANCELLED" },
      },
      select: { purchaseDate: true, total: true },
    }),
  ]);

  const dailySalesMap = new Map<string, number>();
  for (const s of weeklySalesRows) {
    const k = getLocalDateString(new Date(s.saleDate));
    dailySalesMap.set(k, (dailySalesMap.get(k) || 0) + decimalToNumber(s.total));
  }

  const dailyPurchasesMap = new Map<string, number>();
  for (const p of weeklyPurchaseRows) {
    const k = getLocalDateString(new Date(p.purchaseDate));
    dailyPurchasesMap.set(
      k,
      (dailyPurchasesMap.get(k) || 0) + decimalToNumber(p.total)
    );
  }

  const weeklyChart = Array.from({ length: 7 }, (_, idx) => {
    const offset = 6 - idx;
    const d = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - offset
    );
    const key = getLocalDateString(d);
    return {
      name: ARABIC_WEEKDAYS[d.getDay()],
      مبيعات: Math.round((dailySalesMap.get(key) || 0) * 100) / 100,
      مشتريات: Math.round((dailyPurchasesMap.get(key) || 0) * 100) / 100,
    };
  });

  // Top 5 sold products in last 30 days
  const topGroups = await prisma.saleItem.groupBy({
    by: ["productId"],
    where: {
      sale: {
        status: "COMPLETED",
        saleDate: { gte: thirtyDaysAgo },
      },
    },
    _sum: { quantity: true },
    orderBy: { _sum: { quantity: "desc" } },
    take: 5,
  });

  const topProductIds = topGroups.map((g) => g.productId);
  const topProductsLookup = topProductIds.length
    ? await prisma.product.findMany({
        where: { id: { in: topProductIds } },
        select: {
          id: true,
          nameAr: true,
          category: { select: { nameAr: true } },
        },
      })
    : [];
  const productById = new Map(topProductsLookup.map((p) => [p.id, p]));

  const topProducts = topGroups
    .map((g) => {
      const prod = productById.get(g.productId);
      if (!prod) return null;
      return {
        id: prod.id,
        nameAr: prod.nameAr,
        category: { nameAr: prod.category?.nameAr || "عام" },
        totalSold: decimalToNumber(g._sum.quantity),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  // Get low stock products at DB level
  const lowStockRows = await prisma.$queryRaw<LowStockRow[]>`
    SELECT
      s."id",
      s."availableQuantity",
      p."id" AS "productId",
      p."name" AS "productName",
      p."nameAr" AS "productNameAr",
      p."reorderLevel",
      w."id" AS "warehouseId",
      w."name" AS "warehouseName",
      w."nameAr" AS "warehouseNameAr"
    FROM "Stock" s
    INNER JOIN "Product" p ON p."id" = s."productId"
    INNER JOIN "Warehouse" w ON w."id" = s."warehouseId"
    WHERE p."trackInventory" = true
      AND p."isActive" = true
      AND p."reorderLevel" > 0
      AND s."availableQuantity" <= p."reorderLevel"
    ORDER BY s."availableQuantity" ASC
    LIMIT 10
  `;

  const lowStockProducts = lowStockRows.map((stock) => ({
    id: stock.id,
    availableQuantity: Number(stock.availableQuantity),
    product: {
      id: stock.productId,
      name: stock.productName,
      nameAr: stock.productNameAr,
      reorderLevel: Number(stock.reorderLevel),
    },
    warehouse: {
      id: stock.warehouseId,
      name: stock.warehouseName,
      nameAr: stock.warehouseNameAr,
    },
  }));

  // Get recent sales
  const recentSalesRaw = await prisma.sale.findMany({
    where: {
      status: "COMPLETED",
    },
    include: {
      customer: {
        select: {
          id: true,
          name: true,
          nameAr: true,
        },
      },
      user: {
        select: SAFE_USER_SELECT,
      },
    },
    orderBy: {
      saleDate: "desc",
    },
    take: 10,
  });

  const recentSales = recentSalesRaw.map((sale) => ({
    id: sale.id,
    invoiceNumber: sale.invoiceNumber,
    saleDate: sale.saleDate.toISOString(),
    total: decimalToNumber(sale.total),
    customer: sale.customer,
    user: sale.user,
  }));

  return {
    todaySales: {
      total: decimalToNumber(todaySales._sum.total),
      count: todaySales._count || 0,
    },
    monthSales: {
      total: decimalToNumber(monthSales._sum.total),
      count: monthSales._count || 0,
    },
    totalCustomers,
    weeklyChart,
    topProducts,
    lowStockProducts,
    recentSales,
  };
}

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  const data = await getDashboardData();

  return (
    <div className="space-y-6">
      {/* Welcome Message */}
      <div>
        <h1 className="text-3xl font-bold text-foreground">
          مرحباً، {session?.user.fullName}
        </h1>
        <p className="text-muted-foreground mt-1">
          إليك نظرة عامة على نشاط السوبر ماركت اليوم
        </p>
      </div>

      {/* Stats Cards */}
      <DashboardStats
        todaySales={data.todaySales.total}
        todayOrders={data.todaySales.count}
        monthSales={data.monthSales.total}
        totalCustomers={data.totalCustomers}
      />

      {/* Charts and Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Sales Chart */}
        <div className="lg:col-span-2">
          <SalesChart data={data.weeklyChart} />
        </div>

        {/* Recent Sales */}
        <RecentSales sales={data.recentSales} />

        {/* Top Products */}
        <TopProducts products={data.topProducts} />

        {/* Low Stock Alert */}
        <div className="lg:col-span-2">
          <LowStockAlert products={data.lowStockProducts} />
        </div>
      </div>
    </div>
  );
}

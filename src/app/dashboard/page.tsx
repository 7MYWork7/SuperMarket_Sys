import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { decimalToNumber } from "@/lib/utils";
import DashboardStats from "@/components/dashboard/stats";
import RecentSales from "@/components/dashboard/recent-sales";
import SalesChart from "@/components/dashboard/sales-chart";
import LowStockAlert from "@/components/dashboard/low-stock-alert";
import TopProducts from "@/components/dashboard/top-products";

async function getDashboardData() {
  const today = new Date();
  const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const startOfDay = new Date(today.setHours(0, 0, 0, 0));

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

  // Get low stock products - compare availableQuantity with product.reorderLevel
  const allStocks = await prisma.stock.findMany({
    where: {
      product: {
        trackInventory: true,
        reorderLevel: { gt: 0 },
      },
    },
    include: {
      product: true,
      warehouse: true,
    },
    take: 50,
  });

  // Filter in memory: products where availableQuantity <= reorderLevel
  const lowStockProducts = allStocks.filter(
    (stock) => 
      stock.product?.reorderLevel &&
      Number(stock.availableQuantity) <= Number(stock.product.reorderLevel)
  ).slice(0, 10);

  // Get recent sales
  const recentSales = await prisma.sale.findMany({
    where: {
      status: "COMPLETED",
    },
    include: {
      customer: true,
      user: true,
    },
    orderBy: {
      saleDate: "desc",
    },
    take: 10,
  });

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
          <SalesChart />
        </div>

        {/* Recent Sales */}
        <RecentSales sales={data.recentSales} />

        {/* Low Stock Alert */}
        <LowStockAlert products={data.lowStockProducts} />
      </div>
    </div>
  );
}

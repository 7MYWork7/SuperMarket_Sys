import { TrendingUp, ShoppingCart, Users, DollarSign } from "lucide-react";
import { formatCurrency, formatNumber } from "@/lib/utils";

interface DashboardStatsProps {
  todaySales: number;
  todayOrders: number;
  monthSales: number;
  totalCustomers: number;
}

export default function DashboardStats({
  todaySales,
  todayOrders,
  monthSales,
  totalCustomers,
}: DashboardStatsProps) {
  const stats = [
    {
      title: "مبيعات اليوم",
      value: formatCurrency(todaySales),
      icon: DollarSign,
      bgColor: "bg-green-500/10",
      iconColor: "text-green-500",
    },
    {
      title: "طلبات اليوم",
      value: formatNumber(todayOrders, 0),
      icon: ShoppingCart,
      bgColor: "bg-blue-500/10",
      iconColor: "text-blue-500",
    },
    {
      title: "مبيعات الشهر",
      value: formatCurrency(monthSales),
      icon: TrendingUp,
      bgColor: "bg-purple-500/10",
      iconColor: "text-purple-500",
    },
    {
      title: "إجمالي العملاء",
      value: formatNumber(totalCustomers, 0),
      icon: Users,
      bgColor: "bg-orange-500/10",
      iconColor: "text-orange-500",
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
      {stats.map((stat) => {
        const Icon = stat.icon;
        return (
          <div
            key={stat.title}
            className="bg-card rounded-lg border border-border p-6 hover:shadow-lg transition-shadow"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground mb-1">
                  {stat.title}
                </p>
                <p className="text-2xl font-bold text-foreground">
                  {stat.value}
                </p>
              </div>
              <div
                className={`w-12 h-12 ${stat.bgColor} rounded-full flex items-center justify-center`}
              >
                <Icon className={`w-6 h-6 ${stat.iconColor}`} />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

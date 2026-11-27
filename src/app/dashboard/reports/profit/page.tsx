"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import {
  RefreshCw,
  Calendar,
  Download,
  DollarSign,
  TrendingUp,
  TrendingDown,
  Wallet,
  Percent,
  Banknote,
  RotateCcw,
  Receipt,
  Coins,
  AlertTriangle,
} from "lucide-react";
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import {
  formatCurrency,
  decimalToNumber,
  exportToExcel,
  exportToPDF,
} from "@/lib/utils";
import { getLocalDateString } from "@/lib/date-utils";

interface ProfitData {
  summary: {
    totalRevenue: number;
    grossSalesExTax?: number;
    totalReturns?: number;
    totalTaxCollected?: number;
    totalCost: number;
    grossProfit: number;
    totalIncome?: number;
    totalExpenses: number;
    totalDamageLoss?: number;
    netProfit: number;
    profitMargin: string;
    totalSales: number;
    totalReturnCount?: number;
  };
  profitByCategory: {
    categoryName: string;
    profit: number;
  }[];
}

const COLORS = [
  "#2563eb",
  "#16a34a",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#06b6d4",
  "#ec4899",
  "#84cc16",
];

function getDefaultDateRange() {
  const now = new Date();
  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
  return {
    start: getLocalDateString(firstDay),
    end: getLocalDateString(now),
  };
}

export default function ProfitReportPage() {
  const { data: session } = useSession();
  const defaults = getDefaultDateRange();
  const [startDate, setStartDate] = useState(defaults.start);
  const [endDate, setEndDate] = useState(defaults.end);

  const { data, isLoading, refetch } = useQuery<ProfitData>({
    queryKey: ["profit-report", startDate, endDate],
    queryFn: async () => {
      const params = new URLSearchParams({ startDate, endDate });
      const res = await fetch(`/api/reports/profit?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch profit report");
      return res.json();
    },
    enabled: !!session,
  });

  const categoryChartData =
    data?.profitByCategory.map((item) => ({
      name: item.categoryName,
      value: Number(item.profit),
    })) || [];

  const handleExportExcel = () => {
    if (!data) return;
    const rows = data.profitByCategory.map((c) => ({
      التصنيف: c.categoryName,
      "صافي الربح": decimalToNumber(c.profit),
    }));
    exportToExcel(rows, "profit-report", "تقرير الأرباح");
    toast.success("تم تصدير التقرير بنجاح");
  };

  const handleExportPDF = () => {
    if (!data) return;
    const rows = data.profitByCategory.map((c) => ({
      التصنيف: c.categoryName,
      الربح: formatCurrency(decimalToNumber(c.profit)),
    }));
    exportToPDF(rows, "profit-report", "تقرير الأرباح", [
      { header: "التصنيف", key: "التصنيف" },
      { header: "الربح", key: "الربح" },
    ]);
    toast.success("تم تصدير التقرير بنجاح");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">تقرير الأرباح</h1>
          <p className="text-muted-foreground">تحليل الإيرادات والتكاليف والأرباح</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => refetch()}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            تحديث
          </button>
          <button
            onClick={handleExportExcel}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted transition-colors"
          >
            <Download className="w-4 h-4" />
            Excel
          </button>
          <button
            onClick={handleExportPDF}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted transition-colors"
          >
            <Download className="w-4 h-4" />
            PDF
          </button>
        </div>
      </div>

      {/* Date Filters */}
      <div className="bg-card rounded-xl p-6 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-muted-foreground" />
            <label className="text-sm font-medium">من تاريخ</label>
          </div>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          />
          <div className="flex items-center gap-2">
            <label className="text-sm font-medium">إلى تاريخ</label>
          </div>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="bg-card rounded-xl p-6 shadow-sm animate-pulse">
              <div className="h-4 bg-muted rounded w-24 mb-2" />
              <div className="h-8 bg-muted rounded w-32" />
            </div>
          ))}
        </div>
      ) : data ? (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="bg-card rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">
                    صافي الإيرادات (بدون الضريبة)
                  </p>
                  <p className="text-2xl font-bold text-foreground">
                    {formatCurrency(decimalToNumber(data.summary.totalRevenue))}
                  </p>
                </div>
                <div className="p-3 bg-blue-100 rounded-lg">
                  <DollarSign className="w-6 h-6 text-blue-600" />
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">مرتجعات المبيعات</p>
                  <p className="text-2xl font-bold text-red-600">
                    {formatCurrency(decimalToNumber(data.summary.totalReturns ?? 0))}
                  </p>
                </div>
                <div className="p-3 bg-red-100 rounded-lg">
                  <RotateCcw className="w-6 h-6 text-red-600" />
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">الضريبة المحصلة</p>
                  <p className="text-2xl font-bold text-slate-700">
                    {formatCurrency(decimalToNumber(data.summary.totalTaxCollected ?? 0))}
                  </p>
                </div>
                <div className="p-3 bg-slate-100 rounded-lg">
                  <Receipt className="w-6 h-6 text-slate-600" />
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">التكلفة</p>
                  <p className="text-2xl font-bold text-red-600">
                    {formatCurrency(decimalToNumber(data.summary.totalCost))}
                  </p>
                </div>
                <div className="p-3 bg-red-100 rounded-lg">
                  <TrendingDown className="w-6 h-6 text-red-600" />
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">الربح الإجمالي</p>
                  <p className="text-2xl font-bold text-green-600">
                    {formatCurrency(decimalToNumber(data.summary.grossProfit))}
                  </p>
                </div>
                <div className="p-3 bg-green-100 rounded-lg">
                  <TrendingUp className="w-6 h-6 text-green-600" />
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">الإيرادات الإضافية</p>
                  <p className="text-2xl font-bold text-emerald-600">
                    {formatCurrency(decimalToNumber(data.summary.totalIncome ?? 0))}
                  </p>
                </div>
                <div className="p-3 bg-emerald-100 rounded-lg">
                  <Coins className="w-6 h-6 text-emerald-600" />
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">المصروفات</p>
                  <p className="text-2xl font-bold text-orange-600">
                    {formatCurrency(decimalToNumber(data.summary.totalExpenses))}
                  </p>
                </div>
                <div className="p-3 bg-orange-100 rounded-lg">
                  <Wallet className="w-6 h-6 text-orange-600" />
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">خسائر التوالف</p>
                  <p className="text-2xl font-bold text-amber-600">
                    {formatCurrency(decimalToNumber(data.summary.totalDamageLoss ?? 0))}
                  </p>
                </div>
                <div className="p-3 bg-amber-100 rounded-lg">
                  <AlertTriangle className="w-6 h-6 text-amber-600" />
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">صافي الربح</p>
                  <p className="text-2xl font-bold text-foreground">
                    {formatCurrency(decimalToNumber(data.summary.netProfit))}
                  </p>
                </div>
                <div className="p-3 bg-purple-100 rounded-lg">
                  <Banknote className="w-6 h-6 text-purple-600" />
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">هامش الربح</p>
                  <p className="text-2xl font-bold text-foreground">
                    {data.summary.profitMargin}%
                  </p>
                </div>
                <div className="p-3 bg-cyan-100 rounded-lg">
                  <Percent className="w-6 h-6 text-cyan-600" />
                </div>
              </div>
            </div>
          </div>

          {/* Profit by Category Pie Chart */}
          <div className="bg-card rounded-xl p-6 shadow-sm">
            <h3 className="text-lg font-semibold mb-4">الأرباح حسب التصنيف</h3>
            {categoryChartData.length === 0 ? (
              <p className="text-muted-foreground text-center py-8">
                لا توجد بيانات أرباح
              </p>
            ) : (
              <ResponsiveContainer width="100%" height={400}>
                <PieChart>
                  <Pie
                    data={categoryChartData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, percent }) =>
                      `${name} (${(percent * 100).toFixed(1)}%)`
                    }
                    outerRadius={130}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {categoryChartData.map((_, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={COLORS[index % COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number) => [
                      formatCurrency(value),
                      "الربح",
                    ]}
                  />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  RefreshCw,
  Calendar,
  Download,
  UserCheck,
  Receipt,
  Clock,
  DollarSign,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  formatCurrency,
  formatNumber,
  exportToExcel,
  exportToPDF,
} from "@/lib/utils";
import { getLocalDateString } from "@/lib/date-utils";

interface CashierStat {
  userId: string;
  fullName: string;
  username: string;
  ordersCount: number;
  grossSales: number;
  totalDiscounts: number;
  totalTax: number;
  returnsCount: number;
  totalReturns: number;
  netSales: number;
  avgTicket: number;
  shiftsCount: number;
  totalDifference: number;
}

interface CashiersReportData {
  summary: {
    cashierCount: number;
    totalOrders: number;
    totalNetSales: number;
    peakHourLabel: string;
    peakHourSales: number;
  };
  cashiers: CashierStat[];
  hourlyStats: Array<{
    hour: number;
    label: string;
    ordersCount: number;
    totalSales: number;
  }>;
  weekdayStats: Array<{
    dayIndex: number;
    dayName: string;
    ordersCount: number;
    totalSales: number;
  }>;
}

function getDefaultRange() {
  const now = new Date();
  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
  return {
    start: getLocalDateString(firstDay),
    end: getLocalDateString(now),
  };
}

export default function CashiersReportPage() {
  const { data: session } = useSession();
  const defaults = getDefaultRange();
  const [startDate, setStartDate] = useState(defaults.start);
  const [endDate, setEndDate] = useState(defaults.end);

  const { data, isLoading, refetch } = useQuery<CashiersReportData>({
    queryKey: ["cashiers-report", startDate, endDate],
    queryFn: async () => {
      const params = new URLSearchParams({ startDate, endDate });
      const res = await fetch(`/api/reports/cashiers?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch cashiers report");
      return res.json();
    },
    enabled: !!session,
  });

  const handleExportExcel = () => {
    if (!data?.cashiers) return;
    const rows = data.cashiers.map((c) => ({
      الكاشير: c.fullName,
      "عدد الفواتير": c.ordersCount,
      "إجمالي المبيعات": c.grossSales,
      المرتجعات: c.totalReturns,
      "صافي المبيعات": c.netSales,
      "متوسط الفاتورة": c.avgTicket,
      الورديات: c.shiftsCount,
      "فروق الصندوق": c.totalDifference,
    }));
    exportToExcel(rows, "cashiers-report", "أداء الكاشير");
    toast.success("تم تصدير التقرير بنجاح");
  };

  const handleExportPDF = () => {
    if (!data?.cashiers) return;
    const rows = data.cashiers.map((c) => ({
      name: c.fullName,
      orders: String(c.ordersCount),
      gross: formatCurrency(c.grossSales),
      returns: formatCurrency(c.totalReturns),
      net: formatCurrency(c.netSales),
      avg: formatCurrency(c.avgTicket),
      diff: formatCurrency(c.totalDifference),
    }));
    exportToPDF(rows, "cashiers-report", "تقرير أداء الكاشير وساعات الذروة", [
      { header: "الكاشير", key: "name" },
      { header: "الفواتير", key: "orders" },
      { header: "المبيعات", key: "gross" },
      { header: "المرتجعات", key: "returns" },
      { header: "الصافي", key: "net" },
      { header: "المتوسط", key: "avg" },
      { header: "فروق الصندوق", key: "diff" },
    ]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            تقرير أداء الكاشير وساعات الذروة
          </h1>
          <p className="text-muted-foreground">
            تحليل مبيعات الموظفين والورديات وأوقات الذروة اليومية والأسبوعية
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => refetch()}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted text-sm"
          >
            <RefreshCw className="w-4 h-4" />
            تحديث
          </button>
          <button
            onClick={handleExportExcel}
            className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm"
          >
            <Download className="w-4 h-4" />
            Excel
          </button>
          <button
            onClick={handleExportPDF}
            className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm"
          >
            <Download className="w-4 h-4" />
            PDF / طباعة
          </button>
        </div>
      </div>

      {/* Date Filter */}
      <div className="bg-card rounded-xl p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-muted-foreground" />
            <span className="text-sm">من:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-3 py-1.5 border rounded-lg text-sm"
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm">إلى:</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-3 py-1.5 border rounded-lg text-sm"
            />
          </div>
        </div>
      </div>

      {/* Summary */}
      {data && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-card rounded-xl p-5 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">عدد الموظفين النشطين</p>
              <p className="text-2xl font-bold">{data.summary.cashierCount}</p>
            </div>
            <div className="p-3 bg-blue-100 rounded-lg">
              <UserCheck className="w-6 h-6 text-blue-600" />
            </div>
          </div>
          <div className="bg-card rounded-xl p-5 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">إجمالي الفواتير</p>
              <p className="text-2xl font-bold">
                {formatNumber(data.summary.totalOrders, 0)}
              </p>
            </div>
            <div className="p-3 bg-purple-100 rounded-lg">
              <Receipt className="w-6 h-6 text-purple-600" />
            </div>
          </div>
          <div className="bg-card rounded-xl p-5 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">صافي المبيعات</p>
              <p className="text-2xl font-bold text-green-600">
                {formatCurrency(data.summary.totalNetSales)}
              </p>
            </div>
            <div className="p-3 bg-green-100 rounded-lg">
              <DollarSign className="w-6 h-6 text-green-600" />
            </div>
          </div>
          <div className="bg-card rounded-xl p-5 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">ساعة الذروة</p>
              <p className="text-2xl font-bold text-amber-600">
                {data.summary.peakHourLabel}
              </p>
              <p className="text-xs text-muted-foreground">
                {formatCurrency(data.summary.peakHourSales)}
              </p>
            </div>
            <div className="p-3 bg-amber-100 rounded-lg">
              <Clock className="w-6 h-6 text-amber-600" />
            </div>
          </div>
        </div>
      )}

      {/* Charts */}
      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-card rounded-xl p-6 shadow-sm">
            <h3 className="font-semibold mb-4">المبيعات حسب ساعات اليوم</h3>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.hourlyStats}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar
                    dataKey="totalSales"
                    name="المبيعات"
                    fill="#3b82f6"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-card rounded-xl p-6 shadow-sm">
            <h3 className="font-semibold mb-4">المبيعات حسب أيام الأسبوع</h3>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.weekdayStats}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="dayName" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar
                    dataKey="totalSales"
                    name="المبيعات"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Cashiers Table */}
      <div className="bg-card rounded-xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b">
          <h3 className="font-semibold">تفاصيل أداء الموظفين</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted">
              <tr>
                <th className="px-4 py-3 text-right font-semibold">الموظف</th>
                <th className="px-4 py-3 text-right font-semibold">الفواتير</th>
                <th className="px-4 py-3 text-right font-semibold">
                  إجمالي المبيعات
                </th>
                <th className="px-4 py-3 text-right font-semibold">الخصومات</th>
                <th className="px-4 py-3 text-right font-semibold">المرتجعات</th>
                <th className="px-4 py-3 text-right font-semibold">
                  صافي المبيعات
                </th>
                <th className="px-4 py-3 text-right font-semibold">
                  متوسط الفاتورة
                </th>
                <th className="px-4 py-3 text-right font-semibold">الورديات</th>
                <th className="px-4 py-3 text-right font-semibold">
                  فروق الصندوق
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto" />
                  </td>
                </tr>
              ) : !data || data.cashiers.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-8 text-center text-muted-foreground"
                  >
                    لا توجد بيانات للفترة المحددة
                  </td>
                </tr>
              ) : (
                data.cashiers.map((c) => (
                  <tr key={c.userId} className="border-t hover:bg-muted/50">
                    <td className="px-4 py-3">
                      <p className="font-medium">{c.fullName}</p>
                      <p className="text-xs text-muted-foreground">
                        @{c.username}
                      </p>
                    </td>
                    <td className="px-4 py-3">{c.ordersCount}</td>
                    <td className="px-4 py-3">
                      {formatCurrency(c.grossSales)}
                    </td>
                    <td className="px-4 py-3 text-amber-600">
                      {formatCurrency(c.totalDiscounts)}
                    </td>
                    <td className="px-4 py-3 text-red-600">
                      {formatCurrency(c.totalReturns)}
                    </td>
                    <td className="px-4 py-3 font-bold text-green-600">
                      {formatCurrency(c.netSales)}
                    </td>
                    <td className="px-4 py-3">{formatCurrency(c.avgTicket)}</td>
                    <td className="px-4 py-3">{c.shiftsCount}</td>
                    <td
                      className={`px-4 py-3 font-medium ${
                        c.totalDifference < 0
                          ? "text-red-600"
                          : c.totalDifference > 0
                            ? "text-blue-600"
                            : "text-green-600"
                      }`}
                    >
                      {formatCurrency(c.totalDifference)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

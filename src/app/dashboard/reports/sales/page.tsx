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
  ShoppingCart,
  Percent,
  Receipt,
} from "lucide-react";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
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

interface SalesData {
  summary: {
    totalSales: number;
    totalOrders: number;
    totalDiscount: number;
    totalTax: number;
    subtotal: number;
  };
  salesByPaymentMethod: {
    paymentMethod: string;
    _sum: { total: number };
    _count: number;
  }[];
  topProducts: {
    productId: string;
    productName: string;
    quantity: number;
    total: number;
  }[];
  dailySales: Record<string, number>;
}

const PAYMENT_METHODS: Record<string, string> = {
  CASH: "نقدي",
  CARD: "بطاقة",
  BANK_TRANSFER: "تحويل بنكي",
  CREDIT: "آجل",
  MIXED: "مختلط",
};

function getDefaultDateRange() {
  const now = new Date();
  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
  return {
    start: getLocalDateString(firstDay),
    end: getLocalDateString(now),
  };
}

export default function SalesReportPage() {
  const { data: session } = useSession();
  const defaults = getDefaultDateRange();
  const [startDate, setStartDate] = useState(defaults.start);
  const [endDate, setEndDate] = useState(defaults.end);

  const { data, isLoading, refetch } = useQuery<SalesData>({
    queryKey: ["sales-report", startDate, endDate],
    queryFn: async () => {
      const params = new URLSearchParams({ startDate, endDate });
      const res = await fetch(`/api/reports/sales?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch sales report");
      return res.json();
    },
    enabled: !!session,
  });

  const dailySalesChart =
    data?.dailySales
      ? Object.entries(data.dailySales).map(([date, total]) => ({
          date,
          total: Number(total),
        }))
      : [];

  const paymentChart =
    data?.salesByPaymentMethod.map((item) => ({
      name: PAYMENT_METHODS[item.paymentMethod] || item.paymentMethod,
      total: Number(item._sum.total),
      count: item._count,
    })) || [];

  const handleExportExcel = () => {
    if (!data?.topProducts) return;
    const rows = data.topProducts.map((p) => ({
      المنتج: p.productName,
      "الكمية المباعة": decimalToNumber(p.quantity),
      "إجمالي المبيعات": decimalToNumber(p.total),
    }));
    exportToExcel(rows, "sales-report", "تقرير المبيعات");
    toast.success("تم تصدير التقرير بنجاح");
  };

  const handleExportPDF = () => {
    if (!data?.topProducts) return;
    const rows = data.topProducts.map((p) => ({
      المنتج: p.productName,
      الكمية: decimalToNumber(p.quantity),
      الإجمالي: formatCurrency(decimalToNumber(p.total)),
    }));
    exportToPDF(rows, "sales-report", "تقرير المبيعات", [
      { header: "المنتج", key: "المنتج" },
      { header: "الكمية", key: "الكمية" },
      { header: "الإجمالي", key: "الإجمالي" },
    ]);
    toast.success("تم تصدير التقرير بنجاح");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">تقرير المبيعات</h1>
          <p className="text-muted-foreground">تحليل المبيعات وطرق الدفع</p>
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-card rounded-xl p-6 shadow-sm animate-pulse">
              <div className="h-4 bg-muted rounded w-24 mb-2" />
              <div className="h-8 bg-muted rounded w-32" />
            </div>
          ))}
        </div>
      ) : data ? (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-card rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">إجمالي المبيعات</p>
                  <p className="text-2xl font-bold text-foreground">
                    {formatCurrency(decimalToNumber(data.summary.totalSales))}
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
                  <p className="text-sm text-muted-foreground">عدد الطلبات</p>
                  <p className="text-2xl font-bold text-foreground">
                    {data.summary.totalOrders}
                  </p>
                </div>
                <div className="p-3 bg-green-100 rounded-lg">
                  <ShoppingCart className="w-6 h-6 text-green-600" />
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">إجمالي الخصومات</p>
                  <p className="text-2xl font-bold text-red-600">
                    {formatCurrency(decimalToNumber(data.summary.totalDiscount))}
                  </p>
                </div>
                <div className="p-3 bg-red-100 rounded-lg">
                  <Percent className="w-6 h-6 text-red-600" />
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">إجمالي الضريبة</p>
                  <p className="text-2xl font-bold text-foreground">
                    {formatCurrency(decimalToNumber(data.summary.totalTax))}
                  </p>
                </div>
                <div className="p-3 bg-orange-100 rounded-lg">
                  <Receipt className="w-6 h-6 text-orange-600" />
                </div>
              </div>
            </div>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Daily Sales Line Chart */}
            <div className="bg-card rounded-xl p-6 shadow-sm">
              <h3 className="text-lg font-semibold mb-4">المبيعات اليومية</h3>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={dailySalesChart}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip
                    formatter={(value: number) => [
                      formatCurrency(value),
                      "المبيعات",
                    ]}
                  />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="total"
                    stroke="#2563eb"
                    strokeWidth={2}
                    name="المبيعات"
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {/* Payment Method Bar Chart */}
            <div className="bg-card rounded-xl p-6 shadow-sm">
              <h3 className="text-lg font-semibold mb-4">
                المبيعات حسب طريقة الدفع
              </h3>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={paymentChart}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip
                    formatter={(value: number) => [
                      formatCurrency(value),
                      "المبيعات",
                    ]}
                  />
                  <Legend />
                  <Bar dataKey="total" fill="#2563eb" name="المبيعات" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Top Products Table */}
          <div className="bg-card rounded-xl shadow-sm overflow-hidden">
            <div className="p-4 border-b">
              <h3 className="text-lg font-semibold">المنتجات الأكثر مبيعاً</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-muted">
                  <tr>
                    <th className="px-4 py-3 text-right text-sm font-semibold">#</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      المنتج
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      الكمية المباعة
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      إجمالي المبيعات
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.topProducts.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-4 py-8 text-center text-muted-foreground"
                      >
                        لا توجد بيانات
                      </td>
                    </tr>
                  ) : (
                    data.topProducts.map((product, index) => (
                      <tr
                        key={product.productId}
                        className="border-t hover:bg-muted/50 transition-colors"
                      >
                        <td className="px-4 py-3 text-sm">{index + 1}</td>
                        <td className="px-4 py-3 font-medium">
                          {product.productName}
                        </td>
                        <td className="px-4 py-3 text-sm">
                          {decimalToNumber(product.quantity)}
                        </td>
                        <td className="px-4 py-3 font-medium">
                          {formatCurrency(decimalToNumber(product.total))}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

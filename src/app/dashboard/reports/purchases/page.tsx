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
  Receipt,
  RotateCcw,
} from "lucide-react";
import {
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

interface PurchasesData {
  summary: {
    totalAmount: number;
    totalCount: number;
    averageAmount: number;
    totalPaid: number;
    totalDue: number;
    totalReturns: number;
    returnCount: number;
  };
  purchasesBySupplier: {
    supplierId: string;
    supplierName: string;
    totalAmount: number;
    totalPaid: number;
    totalDue: number;
    orderCount: number;
  }[];
  monthlyPurchases: Record<string, number>;
}

function getDefaultDateRange() {
  const now = new Date();
  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
  return {
    start: getLocalDateString(firstDay),
    end: getLocalDateString(now),
  };
}

export default function PurchasesReportPage() {
  const { data: session } = useSession();
  const defaults = getDefaultDateRange();
  const [startDate, setStartDate] = useState(defaults.start);
  const [endDate, setEndDate] = useState(defaults.end);

  const { data, isLoading, refetch } = useQuery<PurchasesData>({
    queryKey: ["purchases-report", startDate, endDate],
    queryFn: async () => {
      const params = new URLSearchParams({ startDate, endDate });
      const res = await fetch(`/api/reports/purchases?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch purchases report");
      return res.json();
    },
    enabled: !!session,
  });

  const monthlyChart =
    data?.monthlyPurchases
      ? Object.entries(data.monthlyPurchases).map(([date, total]) => ({
          date,
          total: Number(total),
        }))
      : [];

  const supplierChart =
    data?.purchasesBySupplier.map((item) => ({
      name: item.supplierName,
      total: decimalToNumber(item.totalAmount),
      paid: decimalToNumber(item.totalPaid),
    })) || [];

  const handleExportExcel = () => {
    if (!data?.purchasesBySupplier) return;
    const rows = data.purchasesBySupplier.map((s) => ({
      المورد: s.supplierName,
      "إجمالي المشتريات": decimalToNumber(s.totalAmount),
      المدفوع: decimalToNumber(s.totalPaid),
      المستحق: decimalToNumber(s.totalDue),
      "عدد الطلبات": s.orderCount,
    }));
    exportToExcel(rows, "purchases-report", "تقرير المشتريات");
    toast.success("تم تصدير التقرير بنجاح");
  };

  const handleExportPDF = () => {
    if (!data?.purchasesBySupplier) return;
    const rows = data.purchasesBySupplier.map((s) => ({
      المورد: s.supplierName,
      المشتريات: formatCurrency(decimalToNumber(s.totalAmount)),
      المدفوع: formatCurrency(decimalToNumber(s.totalPaid)),
      المستحق: formatCurrency(decimalToNumber(s.totalDue)),
      الطلبات: String(s.orderCount),
    }));
    exportToPDF(rows, "purchases-report", "تقرير المشتريات", [
      { header: "المورد", key: "المورد" },
      { header: "المشتريات", key: "المشتريات" },
      { header: "المدفوع", key: "المدفوع" },
      { header: "المستحق", key: "المستحق" },
      { header: "الطلبات", key: "الطلبات" },
    ]);
    toast.success("تم تصدير التقرير بنجاح");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            تقرير المشتريات
          </h1>
          <p className="text-muted-foreground">
            تحليل المشتريات والموردين والمدفوعات
          </p>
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
            <div
              key={i}
              className="bg-card rounded-xl p-6 shadow-sm animate-pulse"
            >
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
                  <p className="text-sm text-muted-foreground">
                    إجمالي المشتريات
                  </p>
                  <p className="text-2xl font-bold text-foreground">
                    {formatCurrency(decimalToNumber(data.summary.totalAmount))}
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
                  <p className="text-sm text-muted-foreground">
                    عدد الفواتير
                  </p>
                  <p className="text-2xl font-bold text-foreground">
                    {data.summary.totalCount}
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
                  <p className="text-sm text-muted-foreground">
                    متوسط الفاتورة
                  </p>
                  <p className="text-2xl font-bold text-foreground">
                    {formatCurrency(
                      decimalToNumber(data.summary.averageAmount)
                    )}
                  </p>
                </div>
                <div className="p-3 bg-purple-100 rounded-lg">
                  <Receipt className="w-6 h-6 text-purple-600" />
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">
                    إجمالي المرتجعات
                  </p>
                  <p className="text-2xl font-bold text-red-600">
                    {formatCurrency(
                      decimalToNumber(data.summary.totalReturns)
                    )}
                  </p>
                </div>
                <div className="p-3 bg-red-100 rounded-lg">
                  <RotateCcw className="w-6 h-6 text-red-600" />
                </div>
              </div>
            </div>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Monthly Purchases Bar Chart */}
            <div className="bg-card rounded-xl p-6 shadow-sm">
              <h3 className="text-lg font-semibold mb-4">
                المشتريات الشهرية
              </h3>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={monthlyChart}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip
                    formatter={(value: number) => [
                      formatCurrency(value),
                      "المشتريات",
                    ]}
                  />
                  <Legend />
                  <Bar
                    dataKey="total"
                    fill="#2563eb"
                    name="المشتريات"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Supplier Purchases Bar Chart */}
            <div className="bg-card rounded-xl p-6 shadow-sm">
              <h3 className="text-lg font-semibold mb-4">
                المشتريات حسب المورد
              </h3>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={supplierChart.slice(0, 10)}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip
                    formatter={(value: number) => [
                      formatCurrency(value),
                      "المشتريات",
                    ]}
                  />
                  <Legend />
                  <Bar dataKey="total" fill="#16a34a" name="المشتريات" />
                  <Bar dataKey="paid" fill="#2563eb" name="المدفوع" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Purchases by Supplier Table */}
          <div className="bg-card rounded-xl shadow-sm overflow-hidden">
            <div className="p-4 border-b">
              <h3 className="text-lg font-semibold">المشتريات حسب المورد</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-muted">
                  <tr>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      #
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      المورد
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      إجمالي المشتريات
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      المدفوع
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      المستحق
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      عدد الطلبات
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.purchasesBySupplier.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-8 text-center text-muted-foreground"
                      >
                        لا توجد بيانات
                      </td>
                    </tr>
                  ) : (
                    data.purchasesBySupplier.map((supplier, index) => (
                      <tr
                        key={supplier.supplierId}
                        className="border-t hover:bg-muted/50 transition-colors"
                      >
                        <td className="px-4 py-3 text-sm">{index + 1}</td>
                        <td className="px-4 py-3 font-medium">
                          {supplier.supplierName}
                        </td>
                        <td className="px-4 py-3 font-medium">
                          {formatCurrency(
                            decimalToNumber(supplier.totalAmount)
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm text-green-600">
                          {formatCurrency(decimalToNumber(supplier.totalPaid))}
                        </td>
                        <td className="px-4 py-3 text-sm text-red-600">
                          {formatCurrency(decimalToNumber(supplier.totalDue))}
                        </td>
                        <td className="px-4 py-3 text-sm">
                          {supplier.orderCount}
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

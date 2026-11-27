"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { useQuery } from "@tanstack/react-query";
import {
  RefreshCw,
  Calendar,
  Truck,
  DollarSign,
  AlertCircle,
  Download,
} from "lucide-react";
import {
  formatCurrency,
  decimalToNumber,
  exportToExcel,
  exportToPDF,
} from "@/lib/utils";
import { getLocalDateString } from "@/lib/date-utils";

interface SupplierReportItem {
  id: string;
  code: string;
  name: string;
  phone: string;
  email: string;
  currentBalance: number;
  totalPurchases: number;
  totalPaid: number;
  totalDue: number;
  orderCount: number;
}

interface SuppliersData {
  summary: {
    totalSuppliers: number;
    totalBalance: number;
    suppliersWithPendingPayments: number;
    topSuppliers: SupplierReportItem[];
  };
  suppliers: SupplierReportItem[];
}

function getDefaultDateRange() {
  const now = new Date();
  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
  return {
    start: getLocalDateString(firstDay),
    end: getLocalDateString(now),
  };
}

export default function SuppliersReportPage() {
  const { data: session } = useSession();
  const defaults = getDefaultDateRange();
  const [startDate, setStartDate] = useState(defaults.start);
  const [endDate, setEndDate] = useState(defaults.end);

  const { data, isLoading, refetch } = useQuery<SuppliersData>({
    queryKey: ["suppliers-report", startDate, endDate],
    queryFn: async () => {
      const params = new URLSearchParams({ startDate, endDate });
      const res = await fetch(`/api/reports/suppliers?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch suppliers report");
      return res.json();
    },
    enabled: !!session,
  });

  const handleExportExcel = () => {
    if (!data?.suppliers) return;
    const rows = data.suppliers.map((s) => ({
      الكود: s.code,
      الاسم: s.name,
      "رقم الهاتف": s.phone || "",
      "إجمالي المشتريات": decimalToNumber(s.totalPurchases),
      "المدفوع": decimalToNumber(s.totalPaid),
      "المستحق": decimalToNumber(s.totalDue),
      "عدد الطلبات": s.orderCount,
      "الرصيد الحالي": decimalToNumber(s.currentBalance),
    }));
    exportToExcel(rows, "suppliers-report", "تقرير الموردين");
  };

  const handleExportPDF = () => {
    if (!data?.suppliers) return;
    const rows = data.suppliers.map((s) => ({
      الكود: s.code,
      الاسم: s.name,
      المشتريات: formatCurrency(decimalToNumber(s.totalPurchases)),
      المدفوع: formatCurrency(decimalToNumber(s.totalPaid)),
      المُستحق: formatCurrency(decimalToNumber(s.totalDue)),
      الطلبات: String(s.orderCount),
      الرصيد: formatCurrency(decimalToNumber(s.currentBalance)),
    }));
    exportToPDF(rows, "suppliers-report", "تقرير الموردين", [
      { header: "الكود", key: "الكود" },
      { header: "الاسم", key: "الاسم" },
      { header: "المشتريات", key: "المشتريات" },
      { header: "المدفوع", key: "المدفوع" },
      { header: "المستحق", key: "المُستحق" },
      { header: "الطلبات", key: "الطلبات" },
      { header: "الرصيد", key: "الرصيد" },
    ]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">تقرير الموردين</h1>
          <p className="text-muted-foreground">
            ملخص الموردين والمشتريات والمدفوعات المعلقة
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
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="bg-card rounded-xl p-6 shadow-sm animate-pulse">
              <div className="h-4 bg-muted rounded w-24 mb-2" />
              <div className="h-8 bg-muted rounded w-32" />
            </div>
          ))}
        </div>
      ) : data ? (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-card rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">
                    إجمالي الموردين
                  </p>
                  <p className="text-2xl font-bold text-foreground">
                    {data.summary.totalSuppliers}
                  </p>
                </div>
                <div className="p-3 bg-blue-100 rounded-lg">
                  <Truck className="w-6 h-6 text-blue-600" />
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">
                    إجمالي الأرصدة
                  </p>
                  <p className="text-2xl font-bold text-foreground">
                    {formatCurrency(decimalToNumber(data.summary.totalBalance))}
                  </p>
                </div>
                <div className="p-3 bg-green-100 rounded-lg">
                  <DollarSign className="w-6 h-6 text-green-600" />
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">
                    موردين بمدفوعات معلقة
                  </p>
                  <p className="text-2xl font-bold text-orange-600">
                    {data.summary.suppliersWithPendingPayments}
                  </p>
                </div>
                <div className="p-3 bg-orange-100 rounded-lg">
                  <AlertCircle className="w-6 h-6 text-orange-600" />
                </div>
              </div>
            </div>
          </div>

          {/* Top Suppliers Table */}
          <div className="bg-card rounded-xl shadow-sm overflow-hidden">
            <div className="p-4 border-b">
              <h3 className="text-lg font-semibold">أفضل الموردين حسب المشتريات</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-muted">
                  <tr>
                    <th className="px-4 py-3 text-right text-sm font-semibold">#</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      الكود
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      الاسم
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
                  {data.summary.topSuppliers.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-8 text-center text-muted-foreground"
                      >
                        لا توجد بيانات
                      </td>
                    </tr>
                  ) : (
                    data.summary.topSuppliers.map((supplier, index) => (
                      <tr
                        key={supplier.id}
                        className="border-t hover:bg-muted/50 transition-colors"
                      >
                        <td className="px-4 py-3 text-sm">{index + 1}</td>
                        <td className="px-4 py-3 text-sm text-muted-foreground">
                          {supplier.code}
                        </td>
                        <td className="px-4 py-3 font-medium">
                          {supplier.name}
                        </td>
                        <td className="px-4 py-3 font-medium">
                          {formatCurrency(
                            decimalToNumber(supplier.totalPurchases)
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

          {/* Suppliers with Pending Payments */}
          <div className="bg-card rounded-xl shadow-sm overflow-hidden">
            <div className="p-4 border-b">
              <h3 className="text-lg font-semibold text-orange-600">
                الموردين بمدفوعات معلقة
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-muted">
                  <tr>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      الاسم
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      رقم الهاتف
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      البريد الإلكتروني
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      الرصيد الحالي
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.suppliers
                    .filter((s) => decimalToNumber(s.currentBalance) > 0)
                    .sort(
                      (a, b) =>
                        decimalToNumber(b.currentBalance) -
                        decimalToNumber(a.currentBalance)
                    )
                    .map((supplier) => (
                      <tr
                        key={supplier.id}
                        className="border-t hover:bg-muted/50 transition-colors"
                      >
                        <td className="px-4 py-3 font-medium">
                          {supplier.name}
                        </td>
                        <td className="px-4 py-3 text-sm">
                          {supplier.phone || "-"}
                        </td>
                        <td className="px-4 py-3 text-sm">
                          {supplier.email || "-"}
                        </td>
                        <td className="px-4 py-3 font-medium text-red-600">
                          {formatCurrency(
                            decimalToNumber(supplier.currentBalance)
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

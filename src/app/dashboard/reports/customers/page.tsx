"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { useQuery } from "@tanstack/react-query";
import {
  RefreshCw,
  Calendar,
  Users,
  DollarSign,
  UserCheck,
  Download,
} from "lucide-react";
import {
  formatCurrency,
  decimalToNumber,
  exportToExcel,
  exportToPDF,
} from "@/lib/utils";
import { getLocalDateString } from "@/lib/date-utils";

interface CustomerReportItem {
  id: string;
  code: string;
  name: string;
  phone: string;
  currentBalance: number;
  creditLimit: number;
  totalPurchases: number;
  orderCount: number;
}

interface CustomersData {
  summary: {
    totalCustomers: number;
    totalBalance: number;
    customersWithBalance: number;
    topCustomers: CustomerReportItem[];
  };
  customers: CustomerReportItem[];
}

function getDefaultDateRange() {
  const now = new Date();
  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
  return {
    start: getLocalDateString(firstDay),
    end: getLocalDateString(now),
  };
}

export default function CustomersReportPage() {
  const { data: session } = useSession();
  const defaults = getDefaultDateRange();
  const [startDate, setStartDate] = useState(defaults.start);
  const [endDate, setEndDate] = useState(defaults.end);

  const { data, isLoading, refetch } = useQuery<CustomersData>({
    queryKey: ["customers-report", startDate, endDate],
    queryFn: async () => {
      const params = new URLSearchParams({ startDate, endDate });
      const res = await fetch(`/api/reports/customers?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch customers report");
      return res.json();
    },
    enabled: !!session,
  });

  const handleExportExcel = () => {
    if (!data?.customers) return;
    const rows = data.customers.map((c) => ({
      الكود: c.code,
      الاسم: c.name,
      "رقم الهاتف": c.phone || "",
      "إجمالي المشتريات": decimalToNumber(c.totalPurchases),
      "عدد الطلبات": c.orderCount,
      "الرصيد الحالي": decimalToNumber(c.currentBalance),
    }));
    exportToExcel(rows, "customers-report", "تقرير العملاء");
  };

  const handleExportPDF = () => {
    if (!data?.customers) return;
    const rows = data.customers.map((c) => ({
      الكود: c.code,
      الاسم: c.name,
      المشتريات: formatCurrency(decimalToNumber(c.totalPurchases)),
      الطلبات: String(c.orderCount),
      الرصيد: formatCurrency(decimalToNumber(c.currentBalance)),
    }));
    exportToPDF(rows, "customers-report", "تقرير العملاء", [
      { header: "الكود", key: "الكود" },
      { header: "الاسم", key: "الاسم" },
      { header: "المشتريات", key: "المشتريات" },
      { header: "الطلبات", key: "الطلبات" },
      { header: "الرصيد", key: "الرصيد" },
    ]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">تقرير العملاء</h1>
          <p className="text-muted-foreground">
            أفضل العملاء والأرصدة وأحجام المشتريات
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
                    إجمالي العملاء
                  </p>
                  <p className="text-2xl font-bold text-foreground">
                    {data.summary.totalCustomers}
                  </p>
                </div>
                <div className="p-3 bg-blue-100 rounded-lg">
                  <Users className="w-6 h-6 text-blue-600" />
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
                    عملاء بأرصدة
                  </p>
                  <p className="text-2xl font-bold text-foreground">
                    {data.summary.customersWithBalance}
                  </p>
                </div>
                <div className="p-3 bg-orange-100 rounded-lg">
                  <UserCheck className="w-6 h-6 text-orange-600" />
                </div>
              </div>
            </div>
          </div>

          {/* Top Customers Table */}
          <div className="bg-card rounded-xl shadow-sm overflow-hidden">
            <div className="p-4 border-b">
              <h3 className="text-lg font-semibold">أفضل العملاء</h3>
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
                      رقم الهاتف
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      إجمالي المشتريات
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      عدد الطلبات
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      الرصيد الحالي
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.summary.topCustomers.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-8 text-center text-muted-foreground"
                      >
                        لا توجد بيانات
                      </td>
                    </tr>
                  ) : (
                    data.summary.topCustomers.map((customer, index) => (
                      <tr
                        key={customer.id}
                        className="border-t hover:bg-muted/50 transition-colors"
                      >
                        <td className="px-4 py-3 text-sm">{index + 1}</td>
                        <td className="px-4 py-3 text-sm text-muted-foreground">
                          {customer.code}
                        </td>
                        <td className="px-4 py-3 font-medium">{customer.name}</td>
                        <td className="px-4 py-3 text-sm">
                          {customer.phone || "-"}
                        </td>
                        <td className="px-4 py-3 font-medium">
                          {formatCurrency(
                            decimalToNumber(customer.totalPurchases)
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm">
                          {customer.orderCount}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`font-medium ${
                              decimalToNumber(customer.currentBalance) > 0
                                ? "text-red-600"
                                : "text-green-600"
                            }`}
                          >
                            {formatCurrency(
                              decimalToNumber(customer.currentBalance)
                            )}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* All Customers by Balance */}
          <div className="bg-card rounded-xl shadow-sm overflow-hidden">
            <div className="p-4 border-b">
              <h3 className="text-lg font-semibold">جميع العملاء حسب الرصيد</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-muted">
                  <tr>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      الاسم
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      الرصيد الحالي
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      الحد الائتماني
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.customers
                    .filter((c) => decimalToNumber(c.currentBalance) > 0)
                    .sort(
                      (a, b) =>
                        decimalToNumber(b.currentBalance) -
                        decimalToNumber(a.currentBalance)
                    )
                    .map((customer) => (
                      <tr
                        key={customer.id}
                        className="border-t hover:bg-muted/50 transition-colors"
                      >
                        <td className="px-4 py-3 font-medium">
                          {customer.name}
                        </td>
                        <td className="px-4 py-3 font-medium text-red-600">
                          {formatCurrency(
                            decimalToNumber(customer.currentBalance)
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm">
                          {formatCurrency(
                            decimalToNumber(customer.creditLimit)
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

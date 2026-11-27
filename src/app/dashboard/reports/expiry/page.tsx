"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  CalendarClock,
  AlertTriangle,
  CheckCircle2,
  XOctagon,
  RefreshCw,
  Download,
  Search,
  Trash2,
} from "lucide-react";
import {
  formatCurrency,
  formatNumber,
  exportToExcel,
  exportToPDF,
} from "@/lib/utils";

interface ExpiryBatchRow {
  id: string;
  batchNumber?: string | null;
  expiryDate: string;
  receivedDate: string;
  daysRemaining: number;
  status: "expired" | "expiring" | "safe";
  quantity: number;
  costPrice: number;
  totalValue: number;
  product: {
    id: string;
    nameAr: string;
    sku: string;
    barcode?: string | null;
    categoryNameAr: string;
    unitNameAr: string;
  };
  warehouse: {
    id: string;
    nameAr: string;
    code: string;
  };
}

interface ExpiryReportResponse {
  summary: {
    expiredCount: number;
    expiringSoonCount: number;
    safeCount: number;
    totalAtRiskValue: number;
    totalTrackedBatches: number;
    thresholdDays: number;
  };
  batches: ExpiryBatchRow[];
}

export default function ExpiryReportPage() {
  const { data: session } = useSession();
  const [days, setDays] = useState("30");
  const [statusFilter, setStatusFilter] = useState("all");
  const [warehouseId, setWarehouseId] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [warehouses, setWarehouses] = useState<Array<{ id: string; nameAr: string }>>([]);
  const [data, setData] = useState<ExpiryReportResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [writingOffId, setWritingOffId] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    fetch("/api/warehouses")
      .then((r) => r.json())
      .then((d) => setWarehouses(d.warehouses || []))
      .catch(() => {});
  }, [session]);

  const fetchReport = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({
        days,
        status: statusFilter,
      });
      if (warehouseId) params.set("warehouseId", warehouseId);
      if (searchTerm.trim()) params.set("search", searchTerm.trim());

      const res = await fetch(`/api/reports/expiry?${params.toString()}`);
      if (!res.ok) throw new Error("Failed");
      const json = await res.json();
      setData(json);
    } catch {
      toast.error("فشل في جلب تقرير الصلاحية");
    } finally {
      setIsLoading(false);
    }
  }, [days, statusFilter, warehouseId, searchTerm]);

  useEffect(() => {
    if (session) fetchReport();
  }, [session, fetchReport]);

  const handleWriteOffExpired = async (row: ExpiryBatchRow) => {
    if (
      !confirm(
        `هل تريد شطب ${row.quantity} ${row.product.unitNameAr} من "${row.product.nameAr}" (تشغيلة ${row.batchNumber || row.id}) كمنتهي الصلاحية؟`
      )
    ) {
      return;
    }

    setWritingOffId(row.id);
    try {
      const res = await fetch("/api/inventory/damaged", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: row.product.id,
          warehouseId: row.warehouse.id,
          quantity: row.quantity,
          type: "EXPIRED",
          batchId: row.id,
          reason: `انتهاء صلاحية تشغيلة ${row.batchNumber || row.id}`,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "فشل الشطب");
      toast.success("تم شطب التشغيلة المنتهية بنجاح");
      window.dispatchEvent(new Event("notifications-updated"));
      fetchReport();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في شطب التشغيلة");
    } finally {
      setWritingOffId(null);
    }
  };

  const handleExportExcel = () => {
    if (!data?.batches) return;
    const rows = data.batches.map((b) => ({
      المنتج: b.product.nameAr,
      SKU: b.product.sku,
      المستودع: b.warehouse.nameAr,
      "رقم التشغيلة": b.batchNumber || "-",
      "تاريخ الانتهاء": new Date(b.expiryDate).toLocaleDateString("ar-EG"),
      "الأيام المتبقية": b.daysRemaining,
      الكمية: b.quantity,
      القيمة: b.totalValue,
      الحالة:
        b.status === "expired"
          ? "منتهي"
          : b.status === "expiring"
            ? "قارب على الانتهاء"
            : "آمن",
    }));
    exportToExcel(rows, "expiry-report", "تقرير الصلاحية");
    toast.success("تم تصدير التقرير بنجاح");
  };

  const handleExportPDF = () => {
    if (!data?.batches) return;
    const rows = data.batches.map((b) => ({
      product: b.product.nameAr,
      warehouse: b.warehouse.nameAr,
      batch: b.batchNumber || "-",
      expiry: new Date(b.expiryDate).toLocaleDateString("ar-EG"),
      days: String(b.daysRemaining),
      qty: formatNumber(b.quantity, 2),
      value: formatCurrency(b.totalValue),
    }));
    exportToPDF(rows, "expiry-report", "تقرير قرب انتهاء الصلاحية", [
      { header: "المنتج", key: "product" },
      { header: "المستودع", key: "warehouse" },
      { header: "التشغيلة", key: "batch" },
      { header: "الانتهاء", key: "expiry" },
      { header: "المتبقي (يوم)", key: "days" },
      { header: "الكمية", key: "qty" },
      { header: "القيمة", key: "value" },
    ]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            تقرير تواريخ الصلاحية والتشغيلات
          </h1>
          <p className="text-muted-foreground">
            متابعة التشغيلات المنتهية والقريبة من الانتهاء وفق نظام FEFO
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={fetchReport}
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

      {/* Filters */}
      <div className="bg-card rounded-xl p-4 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="relative">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="بحث بالمنتج أو الباركود..."
              className="w-full pr-10 pl-3 py-2 border rounded-lg text-sm"
            />
          </div>
          <select
            value={warehouseId}
            onChange={(e) => setWarehouseId(e.target.value)}
            className="w-full px-3 py-2 border rounded-lg text-sm"
          >
            <option value="">جميع المستودعات</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.nameAr}
              </option>
            ))}
          </select>
          <select
            value={days}
            onChange={(e) => setDays(e.target.value)}
            className="w-full px-3 py-2 border rounded-lg text-sm"
          >
            <option value="15">خلال 15 يوماً</option>
            <option value="30">خلال 30 يوماً</option>
            <option value="60">خلال 60 يوماً</option>
            <option value="90">خلال 90 يوماً</option>
            <option value="180">خلال 180 يوماً</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3 py-2 border rounded-lg text-sm"
          >
            <option value="all">جميع التشغيلات</option>
            <option value="at_risk">منتهي + قارب على الانتهاء</option>
            <option value="expired">منتهي الصلاحية فقط</option>
            <option value="expiring">قارب على الانتهاء فقط</option>
            <option value="safe">آمن</option>
          </select>
        </div>
      </div>

      {/* Summary Cards */}
      {data && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-card rounded-xl p-5 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">منتهي الصلاحية</p>
              <p className="text-2xl font-bold text-red-600">
                {data.summary.expiredCount}
              </p>
            </div>
            <div className="p-3 bg-red-100 rounded-lg">
              <XOctagon className="w-6 h-6 text-red-600" />
            </div>
          </div>
          <div className="bg-card rounded-xl p-5 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">
                ينتهي خلال {data.summary.thresholdDays} يوم
              </p>
              <p className="text-2xl font-bold text-amber-600">
                {data.summary.expiringSoonCount}
              </p>
            </div>
            <div className="p-3 bg-amber-100 rounded-lg">
              <AlertTriangle className="w-6 h-6 text-amber-600" />
            </div>
          </div>
          <div className="bg-card rounded-xl p-5 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">تشغيلات آمنة</p>
              <p className="text-2xl font-bold text-green-600">
                {data.summary.safeCount}
              </p>
            </div>
            <div className="p-3 bg-green-100 rounded-lg">
              <CheckCircle2 className="w-6 h-6 text-green-600" />
            </div>
          </div>
          <div className="bg-card rounded-xl p-5 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">
                قيمة المخزون المعرض للخطر
              </p>
              <p className="text-2xl font-bold text-rose-600">
                {formatCurrency(data.summary.totalAtRiskValue)}
              </p>
            </div>
            <div className="p-3 bg-rose-100 rounded-lg">
              <CalendarClock className="w-6 h-6 text-rose-600" />
            </div>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="bg-card rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted">
              <tr>
                <th className="px-4 py-3 text-right font-semibold">المنتج</th>
                <th className="px-4 py-3 text-right font-semibold">المستودع</th>
                <th className="px-4 py-3 text-right font-semibold">التشغيلة</th>
                <th className="px-4 py-3 text-right font-semibold">
                  تاريخ الانتهاء
                </th>
                <th className="px-4 py-3 text-right font-semibold">المتبقي</th>
                <th className="px-4 py-3 text-right font-semibold">الكمية</th>
                <th className="px-4 py-3 text-right font-semibold">القيمة</th>
                <th className="px-4 py-3 text-right font-semibold">الحالة</th>
                <th className="px-4 py-3 text-right font-semibold">إجراء</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto" />
                  </td>
                </tr>
              ) : !data || data.batches.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-8 text-center text-muted-foreground"
                  >
                    لا توجد تشغيلات مطابقة
                  </td>
                </tr>
              ) : (
                data.batches.map((row) => (
                  <tr key={row.id} className="border-t hover:bg-muted/50">
                    <td className="px-4 py-3">
                      <p className="font-medium">{row.product.nameAr}</p>
                      <p className="text-xs text-muted-foreground">
                        {row.product.sku}
                      </p>
                    </td>
                    <td className="px-4 py-3">{row.warehouse.nameAr}</td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {row.batchNumber || "-"}
                    </td>
                    <td className="px-4 py-3">
                      {new Date(row.expiryDate).toLocaleDateString("ar-EG")}
                    </td>
                    <td className="px-4 py-3 font-medium">
                      {row.daysRemaining < 0
                        ? `منتهي منذ ${Math.abs(row.daysRemaining)} يوم`
                        : `${row.daysRemaining} يوم`}
                    </td>
                    <td className="px-4 py-3">
                      {formatNumber(row.quantity, 2)} {row.product.unitNameAr}
                    </td>
                    <td className="px-4 py-3 font-medium">
                      {formatCurrency(row.totalValue)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs ${
                          row.status === "expired"
                            ? "bg-red-100 text-red-700"
                            : row.status === "expiring"
                              ? "bg-amber-100 text-amber-700"
                              : "bg-green-100 text-green-700"
                        }`}
                      >
                        {row.status === "expired"
                          ? "منتهي"
                          : row.status === "expiring"
                            ? "قريب الانتهاء"
                            : "آمن"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {row.status === "expired" ? (
                        <button
                          onClick={() => handleWriteOffExpired(row)}
                          disabled={writingOffId === row.id}
                          className="flex items-center gap-1 px-2.5 py-1 bg-red-600 text-white rounded text-xs hover:bg-red-700 disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          شطب منتهي
                        </button>
                      ) : (
                        <span className="text-muted-foreground text-xs">-</span>
                      )}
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

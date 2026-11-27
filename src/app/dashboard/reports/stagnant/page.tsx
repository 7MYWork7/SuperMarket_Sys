"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { toast } from "sonner";
import {
  RefreshCw,
  Download,
  ArchiveX,
  Package,
  DollarSign,
  ExternalLink,
} from "lucide-react";
import {
  formatCurrency,
  formatNumber,
  exportToExcel,
  exportToPDF,
} from "@/lib/utils";

interface StagnantItem {
  stockId: string;
  productId: string;
  warehouseId: string;
  productNameAr: string;
  sku: string;
  barcode?: string | null;
  categoryNameAr: string;
  unitNameAr: string;
  warehouseNameAr: string;
  quantity: number;
  avgCost: number;
  sellingPrice: number;
  stockValue: number;
  soldInPeriod: number;
  lastSaleDate?: string | null;
  daysSinceLastSale?: number | null;
}

interface StagnantReportResponse {
  summary: {
    stagnantCount: number;
    totalStagnantValue: number;
    totalUnits: number;
    days: number;
    maxQtySold: number;
  };
  items: StagnantItem[];
}

export default function StagnantReportPage() {
  const { data: session } = useSession();
  const [days, setDays] = useState("30");
  const [maxQtySold, setMaxQtySold] = useState("0");
  const [warehouseId, setWarehouseId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [warehouses, setWarehouses] = useState<
    Array<{ id: string; nameAr: string }>
  >([]);
  const [categories, setCategories] = useState<
    Array<{ id: string; nameAr: string }>
  >([]);
  const [data, setData] = useState<StagnantReportResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!session) return;
    Promise.all([fetch("/api/warehouses"), fetch("/api/categories")])
      .then(async ([wRes, cRes]) => {
        if (wRes.ok) {
          const wd = await wRes.json();
          setWarehouses(wd.warehouses || []);
        }
        if (cRes.ok) {
          const cd = await cRes.json();
          setCategories(cd.categories || []);
        }
      })
      .catch(() => {});
  }, [session]);

  const fetchReport = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({
        days,
        maxQtySold,
      });
      if (warehouseId) params.set("warehouseId", warehouseId);
      if (categoryId) params.set("categoryId", categoryId);

      const res = await fetch(`/api/reports/stagnant?${params.toString()}`);
      if (!res.ok) throw new Error("Failed");
      const json = await res.json();
      setData(json);
    } catch {
      toast.error("فشل في جلب تقرير الأصناف الراكدة");
    } finally {
      setIsLoading(false);
    }
  }, [days, maxQtySold, warehouseId, categoryId]);

  useEffect(() => {
    if (session) fetchReport();
  }, [session, fetchReport]);

  const handleExportExcel = () => {
    if (!data?.items) return;
    const rows = data.items.map((item) => ({
      المنتج: item.productNameAr,
      SKU: item.sku,
      الفئة: item.categoryNameAr,
      المستودع: item.warehouseNameAr,
      "الرصيد الحالي": item.quantity,
      "متوسط التكلفة": item.avgCost,
      "القيمة المجمدة": item.stockValue,
      "المبيعات خلال الفترة": item.soldInPeriod,
      "آخر بيع": item.lastSaleDate
        ? new Date(item.lastSaleDate).toLocaleDateString("ar-EG")
        : "لم يُبع مطلقاً",
    }));
    exportToExcel(rows, "stagnant-products-report", "الأصناف الراكدة");
    toast.success("تم تصدير التقرير بنجاح");
  };

  const handleExportPDF = () => {
    if (!data?.items) return;
    const rows = data.items.map((item) => ({
      name: item.productNameAr,
      category: item.categoryNameAr,
      warehouse: item.warehouseNameAr,
      qty: formatNumber(item.quantity, 2),
      value: formatCurrency(item.stockValue),
      sold: formatNumber(item.soldInPeriod, 2),
      lastSale: item.lastSaleDate
        ? new Date(item.lastSaleDate).toLocaleDateString("ar-EG")
        : "لم يُبع",
    }));
    exportToPDF(
      rows,
      "stagnant-products-report",
      `تقرير الأصناف الراكدة (آخر ${days} يوم)`,
      [
        { header: "المنتج", key: "name" },
        { header: "الفئة", key: "category" },
        { header: "المستودع", key: "warehouse" },
        { header: "الرصيد", key: "qty" },
        { header: "القيمة المجمدة", key: "value" },
        { header: "المباع", key: "sold" },
        { header: "آخر بيع", key: "lastSale" },
      ]
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            تقرير الأصناف الراكدة وبطيئة الحركة
          </h1>
          <p className="text-muted-foreground">
            تحديد الأصناف المتوفرة في المخزون ذات المبيعات المنخفضة لتصفيتها أو عمل عروض عليها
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
          <select
            value={days}
            onChange={(e) => setDays(e.target.value)}
            className="w-full px-3 py-2 border rounded-lg text-sm"
          >
            <option value="15">آخر 15 يوماً</option>
            <option value="30">آخر 30 يوماً</option>
            <option value="60">آخر 60 يوماً</option>
            <option value="90">آخر 90 يوماً</option>
            <option value="180">آخر 180 يوماً</option>
          </select>
          <select
            value={maxQtySold}
            onChange={(e) => setMaxQtySold(e.target.value)}
            className="w-full px-3 py-2 border rounded-lg text-sm"
          >
            <option value="0">لم يُبع نهائياً (0 وحدة)</option>
            <option value="5">مبيعات ≤ 5 وحدات</option>
            <option value="10">مبيعات ≤ 10 وحدات</option>
          </select>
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
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full px-3 py-2 border rounded-lg text-sm"
          >
            <option value="">جميع الفئات</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nameAr}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Summary */}
      {data && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-card rounded-xl p-5 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">عدد الأصناف الراكدة</p>
              <p className="text-2xl font-bold text-rose-600">
                {data.summary.stagnantCount}
              </p>
            </div>
            <div className="p-3 bg-rose-100 rounded-lg">
              <ArchiveX className="w-6 h-6 text-rose-600" />
            </div>
          </div>
          <div className="bg-card rounded-xl p-5 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">إجمالي الوحدات الراكدة</p>
              <p className="text-2xl font-bold">
                {formatNumber(data.summary.totalUnits, 2)}
              </p>
            </div>
            <div className="p-3 bg-orange-100 rounded-lg">
              <Package className="w-6 h-6 text-orange-600" />
            </div>
          </div>
          <div className="bg-card rounded-xl p-5 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">رأس المال المجمد</p>
              <p className="text-2xl font-bold text-red-600">
                {formatCurrency(data.summary.totalStagnantValue)}
              </p>
            </div>
            <div className="p-3 bg-red-100 rounded-lg">
              <DollarSign className="w-6 h-6 text-red-600" />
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
                <th className="px-4 py-3 text-right font-semibold">الفئة</th>
                <th className="px-4 py-3 text-right font-semibold">المستودع</th>
                <th className="px-4 py-3 text-right font-semibold">الرصيد</th>
                <th className="px-4 py-3 text-right font-semibold">
                  القيمة المجمدة
                </th>
                <th className="px-4 py-3 text-right font-semibold">
                  المباع بالفترة
                </th>
                <th className="px-4 py-3 text-right font-semibold">آخر بيع</th>
                <th className="px-4 py-3 text-right font-semibold">إجراء</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto" />
                  </td>
                </tr>
              ) : !data || data.items.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-muted-foreground"
                  >
                    لا توجد أصناف راكدة وفق المعايير المحددة
                  </td>
                </tr>
              ) : (
                data.items.map((item) => (
                  <tr key={item.stockId} className="border-t hover:bg-muted/50">
                    <td className="px-4 py-3">
                      <p className="font-medium">{item.productNameAr}</p>
                      <p className="text-xs text-muted-foreground">{item.sku}</p>
                    </td>
                    <td className="px-4 py-3">{item.categoryNameAr}</td>
                    <td className="px-4 py-3">{item.warehouseNameAr}</td>
                    <td className="px-4 py-3">
                      {formatNumber(item.quantity, 2)} {item.unitNameAr}
                    </td>
                    <td className="px-4 py-3 font-bold text-red-600">
                      {formatCurrency(item.stockValue)}
                    </td>
                    <td className="px-4 py-3">
                      {formatNumber(item.soldInPeriod, 2)}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {item.lastSaleDate
                        ? `${new Date(item.lastSaleDate).toLocaleDateString("ar-EG")} (${item.daysSinceLastSale} يوم)`
                        : "لم يُبع مطلقاً"}
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/dashboard/reports/product-card?productId=${encodeURIComponent(item.productId)}`}
                        className="inline-flex items-center gap-1 text-primary hover:underline text-xs"
                      >
                        كارت الصنف
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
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

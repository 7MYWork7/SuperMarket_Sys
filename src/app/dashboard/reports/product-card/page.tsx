"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import { useSession } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  RefreshCw,
  Download,
  FileSpreadsheet,
  ArrowDownLeft,
  ArrowUpRight,
  Package,
} from "lucide-react";
import {
  formatCurrency,
  formatDateTime,
  formatNumber,
  exportToExcel,
  exportToPDF,
} from "@/lib/utils";

interface ProductOption {
  id: string;
  nameAr: string;
  sku: string;
  barcode?: string | null;
}

interface ProductCardData {
  product: {
    id: string;
    nameAr: string;
    sku: string;
    barcode?: string | null;
    categoryNameAr: string;
    unitNameAr: string;
    sellingPrice: number;
    costPrice: number;
  };
  summary: {
    openingBalance: number;
    totalIn: number;
    totalOut: number;
    closingBalance: number;
    currentStock: number;
    currentValue: number;
    movementsCount: number;
  };
  movements: Array<{
    id: string;
    createdAt: string;
    movementType: string;
    quantity: number;
    balanceBefore: number;
    balanceAfter: number;
    unitCost: number | null;
    totalCost: number | null;
    referenceType?: string | null;
    referenceId?: string | null;
    notes?: string | null;
    warehouseNameAr: string;
    userName: string;
  }>;
  activeBatches: Array<{
    id: string;
    warehouseNameAr: string;
    batchNumber?: string | null;
    quantity: number;
    costPrice: number;
    expiryDate?: string | null;
    receivedDate: string;
  }>;
}

const MOVEMENT_LABELS: Record<string, string> = {
  PURCHASE: "مشتريات",
  SALE: "مبيعات",
  RETURN_PURCHASE: "مرتجع مشتريات",
  RETURN_SALE: "مرتجع مبيعات",
  ADJUSTMENT: "تسوية مخزون",
  TRANSFER_IN: "تحويل وارد",
  TRANSFER_OUT: "تحويل صادر",
  DAMAGE: "تالف",
  EXPIRED: "منتهي الصلاحية",
  OPENING_BALANCE: "رصيد افتتاحي",
};

function ProductCardContent() {
  const { data: session } = useSession();
  const searchParams = useSearchParams();
  const initialProductId = searchParams.get("productId") || "";

  const [products, setProducts] = useState<ProductOption[]>([]);
  const [warehouses, setWarehouses] = useState<
    Array<{ id: string; nameAr: string }>
  >([]);
  const [selectedProductId, setSelectedProductId] = useState(initialProductId);
  const [warehouseId, setWarehouseId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [data, setData] = useState<ProductCardData | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!session) return;
    fetch("/api/products?limit=200")
      .then((r) => r.json())
      .then((d) => {
        const list = d.products || [];
        setProducts(list);
        if (!initialProductId && list.length > 0) {
          setSelectedProductId((prev) => prev || list[0].id);
        }
      })
      .catch(() => {});

    fetch("/api/warehouses")
      .then((r) => r.json())
      .then((d) => setWarehouses(d.warehouses || []))
      .catch(() => {});
  }, [session, initialProductId]);

  const fetchCard = useCallback(async () => {
    if (!selectedProductId) return;
    setIsLoading(true);
    try {
      const params = new URLSearchParams({ productId: selectedProductId });
      if (warehouseId) params.set("warehouseId", warehouseId);
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);

      const res = await fetch(
        `/api/reports/product-card?${params.toString()}`
      );
      if (!res.ok) throw new Error("Failed");
      const json = await res.json();
      setData(json);
    } catch {
      toast.error("فشل في جلب كارت الصنف");
    } finally {
      setIsLoading(false);
    }
  }, [selectedProductId, warehouseId, startDate, endDate]);

  useEffect(() => {
    if (session && selectedProductId) {
      fetchCard();
    }
  }, [session, selectedProductId, fetchCard]);

  const handleExportExcel = () => {
    if (!data?.movements) return;
    const rows = data.movements.map((m) => ({
      التاريخ: formatDateTime(m.createdAt),
      المستودع: m.warehouseNameAr,
      الحركة: MOVEMENT_LABELS[m.movementType] || m.movementType,
      الكمية: m.quantity,
      "الرصيد قبل": m.balanceBefore,
      "الرصيد بعد": m.balanceAfter,
      التكلفة: m.unitCost ?? 0,
      الموظف: m.userName,
      ملاحظات: m.notes || "",
    }));
    exportToExcel(rows, `product-card-${data.product.sku}`, "كارت الصنف");
    toast.success("تم تصدير كارت الصنف");
  };

  const handleExportPDF = () => {
    if (!data?.movements) return;
    const rows = data.movements.map((m) => ({
      date: formatDateTime(m.createdAt),
      warehouse: m.warehouseNameAr,
      type: MOVEMENT_LABELS[m.movementType] || m.movementType,
      qty: formatNumber(m.quantity, 2),
      before: formatNumber(m.balanceBefore, 2),
      after: formatNumber(m.balanceAfter, 2),
      user: m.userName,
    }));
    exportToPDF(
      rows,
      `product-card-${data.product.sku}`,
      `كارت الصنف: ${data.product.nameAr}`,
      [
        { header: "التاريخ", key: "date" },
        { header: "المستودع", key: "warehouse" },
        { header: "نوع الحركة", key: "type" },
        { header: "الكمية", key: "qty" },
        { header: "قبل", key: "before" },
        { header: "بعد", key: "after" },
        { header: "المستخدم", key: "user" },
      ]
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            كارت الصنف التفصيلي (Stock Card)
          </h1>
          <p className="text-muted-foreground">
            تتبع الرصيد الافتتاحي والوارد والمنصرف والرصيد التراكمي والتشغيلات لكل صنف
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={fetchCard}
            disabled={!selectedProductId}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted text-sm"
          >
            <RefreshCw className="w-4 h-4" />
            تحديث
          </button>
          <button
            onClick={handleExportExcel}
            disabled={!data}
            className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            Excel
          </button>
          <button
            onClick={handleExportPDF}
            disabled={!data}
            className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            PDF / طباعة
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-card rounded-xl p-4 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">الصنف *</label>
            <select
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="w-full px-3 py-2 border rounded-lg text-sm"
            >
              <option value="">اختر المنتج</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nameAr} ({p.sku})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">المستودع</label>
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
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">من تاريخ</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 border rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">إلى تاريخ</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2 border rounded-lg text-sm"
            />
          </div>
        </div>
      </div>

      {data && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-card rounded-xl p-5 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">رصيد بداية الفترة</p>
                <p className="text-2xl font-bold">
                  {formatNumber(data.summary.openingBalance, 2)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {data.product.unitNameAr}
                </p>
              </div>
              <div className="p-3 bg-blue-100 rounded-lg">
                <FileSpreadsheet className="w-6 h-6 text-blue-600" />
              </div>
            </div>
            <div className="bg-card rounded-xl p-5 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">إجمالي الوارد</p>
                <p className="text-2xl font-bold text-green-600">
                  +{formatNumber(data.summary.totalIn, 2)}
                </p>
              </div>
              <div className="p-3 bg-green-100 rounded-lg">
                <ArrowDownLeft className="w-6 h-6 text-green-600" />
              </div>
            </div>
            <div className="bg-card rounded-xl p-5 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">إجمالي المنصرف</p>
                <p className="text-2xl font-bold text-red-600">
                  -{formatNumber(data.summary.totalOut, 2)}
                </p>
              </div>
              <div className="p-3 bg-red-100 rounded-lg">
                <ArrowUpRight className="w-6 h-6 text-red-600" />
              </div>
            </div>
            <div className="bg-card rounded-xl p-5 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">
                  الرصيد الحالي / الختامي
                </p>
                <p className="text-2xl font-bold text-primary">
                  {formatNumber(data.summary.closingBalance, 2)}
                </p>
                <p className="text-xs text-muted-foreground">
                  القيمة: {formatCurrency(data.summary.currentValue)}
                </p>
              </div>
              <div className="p-3 bg-primary/10 rounded-lg">
                <Package className="w-6 h-6 text-primary" />
              </div>
            </div>
          </div>

          {data.activeBatches.length > 0 && (
            <div className="bg-card rounded-xl shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b">
                <h3 className="font-semibold">التشغيلات النشطة الحالية (FEFO)</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted">
                    <tr>
                      <th className="px-4 py-2 text-right font-semibold">
                        المستودع
                      </th>
                      <th className="px-4 py-2 text-right font-semibold">
                        رقم التشغيلة
                      </th>
                      <th className="px-4 py-2 text-right font-semibold">
                        الكمية المتبقية
                      </th>
                      <th className="px-4 py-2 text-right font-semibold">
                        التكلفة
                      </th>
                      <th className="px-4 py-2 text-right font-semibold">
                        تاريخ الانتهاء
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.activeBatches.map((b) => (
                      <tr key={b.id} className="border-t">
                        <td className="px-4 py-2">{b.warehouseNameAr}</td>
                        <td className="px-4 py-2 font-mono text-xs">
                          {b.batchNumber || "-"}
                        </td>
                        <td className="px-4 py-2 font-medium">
                          {formatNumber(b.quantity, 2)}
                        </td>
                        <td className="px-4 py-2">
                          {formatCurrency(b.costPrice)}
                        </td>
                        <td className="px-4 py-2">
                          {b.expiryDate
                            ? new Date(b.expiryDate).toLocaleDateString("ar-EG")
                            : "غير محدد"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="bg-card rounded-xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b">
              <h3 className="font-semibold">
                سجل حركات الصنف ({data.movements.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted">
                  <tr>
                    <th className="px-4 py-3 text-right font-semibold">
                      التاريخ
                    </th>
                    <th className="px-4 py-3 text-right font-semibold">
                      المستودع
                    </th>
                    <th className="px-4 py-3 text-right font-semibold">
                      نوع الحركة
                    </th>
                    <th className="px-4 py-3 text-right font-semibold">
                      الكمية
                    </th>
                    <th className="px-4 py-3 text-right font-semibold">
                      الرصيد قبل
                    </th>
                    <th className="px-4 py-3 text-right font-semibold">
                      الرصيد بعد
                    </th>
                    <th className="px-4 py-3 text-right font-semibold">
                      التكلفة
                    </th>
                    <th className="px-4 py-3 text-right font-semibold">
                      المستخدم
                    </th>
                    <th className="px-4 py-3 text-right font-semibold">
                      ملاحظات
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
                  ) : data.movements.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="px-4 py-8 text-center text-muted-foreground"
                      >
                        لا توجد حركات في هذه الفترة
                      </td>
                    </tr>
                  ) : (
                    data.movements.map((m) => (
                      <tr key={m.id} className="border-t hover:bg-muted/50">
                        <td className="px-4 py-2.5 text-xs">
                          {formatDateTime(m.createdAt)}
                        </td>
                        <td className="px-4 py-2.5">{m.warehouseNameAr}</td>
                        <td className="px-4 py-2.5">
                          <span className="px-2 py-0.5 rounded bg-muted text-xs">
                            {MOVEMENT_LABELS[m.movementType] || m.movementType}
                          </span>
                        </td>
                        <td
                          className={`px-4 py-2.5 font-semibold ${
                            m.quantity >= 0 ? "text-green-600" : "text-red-600"
                          }`}
                        >
                          {m.quantity >= 0 ? `+${m.quantity}` : m.quantity}
                        </td>
                        <td className="px-4 py-2.5 text-muted-foreground">
                          {formatNumber(m.balanceBefore, 2)}
                        </td>
                        <td className="px-4 py-2.5 font-medium">
                          {formatNumber(m.balanceAfter, 2)}
                        </td>
                        <td className="px-4 py-2.5">
                          {m.unitCost !== null
                            ? formatCurrency(m.unitCost)
                            : "-"}
                        </td>
                        <td className="px-4 py-2.5 text-xs">{m.userName}</td>
                        <td className="px-4 py-2.5 text-xs text-muted-foreground">
                          {m.notes || "-"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function ProductCardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-16">
          <RefreshCw className="w-6 h-6 animate-spin text-primary" />
        </div>
      }
    >
      <ProductCardContent />
    </Suspense>
  );
}

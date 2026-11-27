"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  Search,
  RefreshCw,
  ClipboardCheck,
  Check,
  X,
} from "lucide-react";
import { formatNumber, decimalToNumber } from "@/lib/utils";

interface StockItem {
  id: string;
  productId: string;
  warehouseId: string;
  quantity: number;
  availableQuantity: number;
  avgCost: number;
  totalValue: number;
  product: {
    id: string;
    nameAr: string;
    sku: string;
    barcode?: string;
    category: { nameAr: string };
    brand?: { nameAr: string };
    unit: { nameAr: string };
  };
  warehouse: {
    id: string;
    nameAr: string;
    code: string;
  };
}

interface Warehouse {
  id: string;
  nameAr: string;
  code: string;
}

export default function CountingPage() {
  const { data: session } = useSession();
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedWarehouse, setSelectedWarehouse] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [countInputs, setCountInputs] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [completedCount, setCompletedCount] = useState(0);

  const fetchStock = async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedWarehouse) params.set("warehouseId", selectedWarehouse);

      const [stockRes, whRes] = await Promise.all([
        fetch(`/api/inventory/counting?${params}`),
        fetch("/api/warehouses"),
      ]);
      const stockData = await stockRes.json();
      const whData = await whRes.json();
      setStockItems(stockData.stock || []);
      setWarehouses(whData.warehouses || []);
    } catch {
      toast.error("فشل في جلب بيانات المخزون");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (session) fetchStock();
  }, [session, selectedWarehouse]);

  const filtered = stockItems.filter(
    (s) =>
      !searchTerm ||
      s.product.nameAr.includes(searchTerm) ||
      s.product.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.product.barcode?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleSubmitCount = async (item: StockItem) => {
    const countedStr = countInputs[item.id];
    if (!countedStr && countedStr !== "0") {
      toast.error("يرجى إدخال الكمية المعدودة");
      return;
    }

    const countedQty = Number(countedStr);
    if (isNaN(countedQty) || countedQty < 0) {
      toast.error("الكمية غير صالحة");
      return;
    }

    setSubmittingId(item.id);
    try {
      const res = await fetch("/api/inventory/counting", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: item.productId,
          warehouseId: item.warehouseId,
          countedQuantity: countedQty,
          notes: "عد يدوي",
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "فشل في حفظ العد");
      }

      const result = await res.json();
      if (result.diff === 0) {
        toast.success(`✓ ${item.product.nameAr}: المخزون متطابق`);
      } else if (result.diff > 0) {
        toast.success(`+ ${item.product.nameAr}: زيادة ${result.diff}`);
      } else {
        toast.success(`- ${item.product.nameAr}: نقص ${Math.abs(result.diff)}`);
      }

      setCompletedCount((c) => c + 1);
      setCountInputs((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      fetchStock();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في الحفظ");
    } finally {
      setSubmittingId(null);
    }
  };

  const getDiscrepancy = (item: StockItem) => {
    const counted = countInputs[item.id];
    if (counted === undefined || counted === "") return null;
    const diff = Number(counted) - decimalToNumber(item.quantity);
    return diff;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">عد المخزون</h1>
          <p className="text-muted-foreground">
            مقارنة المخزون الفعلي بالنظام وتسجيل الفروقات
          </p>
        </div>
        <div className="flex items-center gap-4">
          {completedCount > 0 && (
            <span className="text-sm text-green-600 font-medium">
              تم عد {completedCount} منتج
            </span>
          )}
          <button
            onClick={fetchStock}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            تحديث
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-card rounded-xl p-4 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="بحث بالمنتج، SKU، باركود..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <select
            value={selectedWarehouse}
            onChange={(e) => setSelectedWarehouse(e.target.value)}
            className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="">جميع المستودعات</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>{w.nameAr}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Counting Table */}
      <div className="bg-card rounded-xl shadow-sm overflow-hidden">
        <table className="w-full">
          <thead className="bg-muted">
            <tr>
              <th className="px-4 py-3 text-right text-sm font-semibold">المنتج</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">المستودع</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">الكمية بالنظام</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">الكمية الفعلية</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">الفرق</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">إجراء</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center">
                  <div className="flex items-center justify-center gap-2">
                    <RefreshCw className="w-5 h-5 animate-spin" />
                    جاري التحميل...
                  </div>
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                  لا توجد منتجات
                </td>
              </tr>
            ) : (
              filtered.map((item) => {
                const systemQty = decimalToNumber(item.quantity);
                const diff = getDiscrepancy(item);
                const isSubmitting = submittingId === item.id;

                return (
                  <tr
                    key={item.id}
                    className="border-t hover:bg-muted/50 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-sm">{item.product.nameAr}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.product.sku}
                        {item.product.barcode && ` | ${item.product.barcode}`}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-sm">{item.warehouse.nameAr}</td>
                    <td className="px-4 py-3 font-medium">
                      {formatNumber(systemQty, 3)}
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="number"
                        step="0.001"
                        min="0"
                        value={countInputs[item.id] || ""}
                        onChange={(e) =>
                          setCountInputs((prev) => ({
                            ...prev,
                            [item.id]: e.target.value,
                          }))
                        }
                        placeholder="0"
                        className="w-28 px-3 py-1 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    </td>
                    <td className="px-4 py-3">
                      {diff !== null && (
                        <span
                          className={`font-medium ${
                            diff === 0
                              ? "text-green-600"
                              : diff > 0
                              ? "text-blue-600"
                              : "text-red-600"
                          }`}
                        >
                          {diff === 0 ? (
                            <Check className="w-5 h-5 inline" />
                          ) : (
                            `${diff > 0 ? "+" : ""}${formatNumber(diff, 3)}`
                          )}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => handleSubmitCount(item)}
                        disabled={isSubmitting || countInputs[item.id] === undefined}
                        className="px-3 py-1 bg-primary text-primary-foreground rounded-lg text-sm hover:bg-primary/90 transition-colors disabled:opacity-50"
                      >
                        {isSubmitting ? "جاري..." : "حفظ"}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

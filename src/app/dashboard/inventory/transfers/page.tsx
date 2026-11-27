"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  Search,
  Plus,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ArrowLeftRight,
} from "lucide-react";
import { formatNumber, decimalToNumber } from "@/lib/utils";

interface Transfer {
  id: string;
  productId: string;
  warehouseId: string;
  quantity: number;
  quantityBefore: number;
  quantityAfter: number;
  notes: string | null;
  movementType: string;
  createdAt: string;
  product: {
    nameAr: string;
    sku: string;
    unit: { nameAr: string };
  };
  warehouse: { nameAr: string; code: string };
  user: { fullName: string };
}

interface Warehouse {
  id: string;
  nameAr: string;
  code: string;
}

interface Product {
  id: string;
  nameAr: string;
  sku: string;
}

interface Stock {
  productId: string;
  warehouseId: string;
  availableQuantity: number;
  product: Product;
  warehouse: Warehouse;
}

export default function TransfersPage() {
  const { data: session } = useSession();
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [stock, setStock] = useState<Stock[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [form, setForm] = useState({
    productId: "",
    fromWarehouseId: "",
    toWarehouseId: "",
    quantity: "",
    notes: "",
  });

  const fetchTransfers = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/inventory/transfers?page=${currentPage}&limit=20`);
      const data = await res.json();
      setTransfers(data.transfers || []);
      setTotalPages(data.pagination?.totalPages || 1);
    } catch {
      toast.error("فشل في جلب التحويلات");
    } finally {
      setIsLoading(false);
    }
  };

  const fetchFormData = async () => {
    try {
      const [whRes, stockRes] = await Promise.all([
        fetch("/api/warehouses"),
        fetch("/api/inventory?limit=1000"),
      ]);
      setWarehouses((await whRes.json()).warehouses || []);
      setStock((await stockRes.json()).stock || []);
    } catch {
      toast.error("فشل في جلب البيانات");
    }
  };

  useEffect(() => {
    if (session) fetchTransfers();
  }, [session, currentPage]);

  useEffect(() => {
    if (showForm) fetchFormData();
  }, [showForm]);

  const getAvailableQty = (productId: string, warehouseId: string) => {
    const s = stock.find(
      (st) => st.productId === productId && st.warehouseId === warehouseId
    );
    return s ? decimalToNumber(s.availableQuantity) : 0;
  };

  const sourceProducts = stock.filter(
    (s) => s.warehouseId === form.fromWarehouseId
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.productId || !form.fromWarehouseId || !form.toWarehouseId || !form.quantity) {
      toast.error("يرجى ملء جميع الحقول المطلوبة");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/inventory/transfers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: form.productId,
          fromWarehouseId: form.fromWarehouseId,
          toWarehouseId: form.toWarehouseId,
          quantity: Number(form.quantity),
          notes: form.notes || undefined,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "فشل في التحويل");
      }

      toast.success("تم تحويل المخزون بنجاح");
      setShowForm(false);
      setForm({ productId: "", fromWarehouseId: "", toWarehouseId: "", quantity: "", notes: "" });
      fetchTransfers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في التحويل");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">تحويلات المخزون</h1>
          <p className="text-muted-foreground">نقل المنتجات بين المستودعات</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchTransfers}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            تحديث
          </button>
          <button
            onClick={() => setShowForm(!showForm)}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
          >
            <Plus className="w-4 h-4" />
            تحويل جديد
          </button>
        </div>
      </div>

      {showForm && (
        <div className="bg-card rounded-xl p-6 shadow-sm border">
          <h2 className="text-lg font-semibold mb-4">تحويل جديد</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">المستودع المصدر *</label>
                <select
                  value={form.fromWarehouseId}
                  onChange={(e) =>
                    setForm({ ...form, fromWarehouseId: e.target.value, productId: "" })
                  }
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                >
                  <option value="">اختر المستودع المصدر</option>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>{w.nameAr}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">المستودع الوجهة *</label>
                <select
                  value={form.toWarehouseId}
                  onChange={(e) => setForm({ ...form, toWarehouseId: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                >
                  <option value="">اختر المستودع الوجهة</option>
                  {warehouses
                    .filter((w) => w.id !== form.fromWarehouseId)
                    .map((w) => (
                      <option key={w.id} value={w.id}>{w.nameAr}</option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">المنتج *</label>
                <select
                  value={form.productId}
                  onChange={(e) => setForm({ ...form, productId: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                  disabled={!form.fromWarehouseId}
                >
                  <option value="">اختر المنتج</option>
                  {sourceProducts.map((s) => (
                    <option key={s.productId} value={s.productId}>
                      {s.product.nameAr} - متوفر: {formatNumber(decimalToNumber(s.availableQuantity), 3)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">الكمية *</label>
                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  value={form.quantity}
                  onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium mb-1">ملاحظات</label>
                <textarea
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  rows={2}
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
              >
                {isSubmitting ? "جاري التحويل..." : "تنفيذ التحويل"}
              </button>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-6 py-2 border rounded-lg hover:bg-muted transition-colors"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="bg-card rounded-xl shadow-sm overflow-hidden">
        <table className="w-full">
          <thead className="bg-muted">
            <tr>
              <th className="px-4 py-3 text-right text-sm font-semibold">التاريخ</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">المنتج</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">من</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">إلى</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">الكمية</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">ملاحظات</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">المستخدم</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center">
                  <div className="flex items-center justify-center gap-2">
                    <RefreshCw className="w-5 h-5 animate-spin" />
                    جاري التحميل...
                  </div>
                </td>
              </tr>
            ) : transfers.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  لا توجد تحويلات
                </td>
              </tr>
            ) : (
              transfers.map((t) => (
                <tr key={t.id} className="border-t hover:bg-muted/50 transition-colors">
                  <td className="px-4 py-3 text-sm">
                    {new Date(t.createdAt).toLocaleDateString("ar-EG")}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-sm">{t.product.nameAr}</p>
                    <p className="text-xs text-muted-foreground">{t.product.sku}</p>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {t.movementType === "TRANSFER_OUT"
                      ? t.warehouse.nameAr
                      : "-"}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {t.movementType === "TRANSFER_IN"
                      ? t.warehouse.nameAr
                      : "-"}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`font-medium ${
                        t.movementType === "TRANSFER_IN"
                          ? "text-green-600"
                          : "text-red-600"
                      }`}
                    >
                      {t.movementType === "TRANSFER_IN" ? "+" : ""}
                      {formatNumber(Math.abs(t.quantity), 3)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">
                    {t.notes || "-"}
                  </td>
                  <td className="px-4 py-3 text-sm">{t.user.fullName}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage === 1}
            className="p-2 border rounded-lg disabled:opacity-50 hover:bg-muted"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <span className="px-4 py-2">
            صفحة {currentPage} من {totalPages}
          </span>
          <button
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage >= totalPages}
            className="p-2 border rounded-lg disabled:opacity-50 hover:bg-muted"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

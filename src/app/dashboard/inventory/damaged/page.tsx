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
  AlertTriangle,
  XCircle,
} from "lucide-react";
import { formatNumber, decimalToNumber, formatCurrency } from "@/lib/utils";

interface DamagedItem {
  id: string;
  productId: string;
  warehouseId: string;
  quantity: number;
  quantityBefore: number;
  quantityAfter: number;
  unitCost: number | null;
  totalCost: number | null;
  notes: string | null;
  movementType: string;
  createdAt: string;
  product: {
    nameAr: string;
    sku: string;
    unit: { nameAr: string };
  };
  warehouse: { nameAr: string };
  user: { fullName: string };
}

interface Warehouse {
  id: string;
  nameAr: string;
}

interface Stock {
  productId: string;
  warehouseId: string;
  availableQuantity: number;
  product: { id: string; nameAr: string; sku: string };
  warehouse: { id: string; nameAr: string };
}

export default function DamagedPage() {
  const { data: session } = useSession();
  const [items, setItems] = useState<DamagedItem[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [stock, setStock] = useState<Stock[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [filterType, setFilterType] = useState<"DAMAGE" | "EXPIRED" | "">("");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [form, setForm] = useState({
    productId: "",
    warehouseId: "",
    quantity: "",
    type: "DAMAGE" as "DAMAGE" | "EXPIRED",
    reason: "",
    notes: "",
  });

  const fetchItems = async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({
        page: currentPage.toString(),
        limit: "20",
      });
      if (filterType) params.set("type", filterType);

      const res = await fetch(`/api/inventory/damaged?${params}`);
      const data = await res.json();
      setItems(data.items || []);
      setTotalPages(data.pagination?.totalPages || 1);
    } catch {
      toast.error("فشل في جلب البيانات");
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
    if (session) fetchItems();
  }, [session, currentPage, filterType]);

  useEffect(() => {
    if (showForm) fetchFormData();
  }, [showForm]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.productId || !form.warehouseId || !form.quantity) {
      toast.error("يرجى ملء جميع الحقول المطلوبة");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/inventory/damaged", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: form.productId,
          warehouseId: form.warehouseId,
          quantity: Number(form.quantity),
          type: form.type,
          reason: form.reason || undefined,
          notes: form.notes || undefined,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "فشل في التسجيل");
      }

      toast.success("تم تسجيل التالف بنجاح");
      setShowForm(false);
      setForm({ productId: "", warehouseId: "", quantity: "", type: "DAMAGE", reason: "", notes: "" });
      fetchItems();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في التسجيل");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">المنتجات التالفة / منتهية الصلاحية</h1>
          <p className="text-muted-foreground">تسجيل المنتجات التالفة أو منتهية الصلاحية</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchItems}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            تحديث
          </button>
          <button
            onClick={() => setShowForm(!showForm)}
            className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
          >
            <Plus className="w-4 h-4" />
            تسجيل تالف
          </button>
        </div>
      </div>

      {showForm && (
        <div className="bg-card rounded-xl p-6 shadow-sm border">
          <h2 className="text-lg font-semibold mb-4">تسجيل منتج تالف/منتهي الصلاحية</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">النوع *</label>
                <select
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value as "DAMAGE" | "EXPIRED" })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="DAMAGE">تلف</option>
                  <option value="EXPIRED">انتهاء الصلاحية</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">المستودع *</label>
                <select
                  value={form.warehouseId}
                  onChange={(e) => setForm({ ...form, warehouseId: e.target.value, productId: "" })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                >
                  <option value="">اختر المستودع</option>
                  {warehouses.map((w) => (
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
                  disabled={!form.warehouseId}
                >
                  <option value="">اختر المنتج</option>
                  {stock
                    .filter((s) => s.warehouseId === form.warehouseId)
                    .map((s) => (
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
                <label className="block text-sm font-medium mb-1">سبب التلف</label>
                <input
                  type="text"
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="سبب التلف أو انتهاء الصلاحية..."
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
                className="px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {isSubmitting ? "جاري التسجيل..." : "تسجيل"}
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

      {/* Filter */}
      <div className="bg-card rounded-xl p-4 shadow-sm">
        <div className="flex items-center gap-4">
          <span className="text-sm font-medium">التصفية:</span>
          {["", "DAMAGE", "EXPIRED"].map((t) => (
            <button
              key={t}
              onClick={() => { setFilterType(t as "" | "DAMAGE" | "EXPIRED"); setCurrentPage(1); }}
              className={`px-4 py-2 rounded-lg text-sm transition-colors ${
                filterType === t
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted hover:bg-muted/80"
              }`}
            >
              {t === "" ? "الكل" : t === "DAMAGE" ? "تلف" : "انتهاء صلاحية"}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-card rounded-xl shadow-sm overflow-hidden">
        <table className="w-full">
          <thead className="bg-muted">
            <tr>
              <th className="px-4 py-3 text-right text-sm font-semibold">التاريخ</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">النوع</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">المنتج</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">المستودع</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">الكمية</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">السبب</th>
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
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  لا توجد منتجات تالفة
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id} className="border-t hover:bg-muted/50 transition-colors">
                  <td className="px-4 py-3 text-sm">
                    {new Date(item.createdAt).toLocaleDateString("ar-EG")}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-1 rounded-full text-xs font-medium ${
                        item.movementType === "DAMAGE"
                          ? "bg-red-100 text-red-700"
                          : "bg-orange-100 text-orange-700"
                      }`}
                    >
                      {item.movementType === "DAMAGE" ? "تلف" : "انتهاء صلاحية"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-sm">{item.product.nameAr}</p>
                    <p className="text-xs text-muted-foreground">{item.product.sku}</p>
                  </td>
                  <td className="px-4 py-3 text-sm">{item.warehouse.nameAr}</td>
                  <td className="px-4 py-3 font-medium text-red-600">
                    -{formatNumber(Math.abs(item.quantity), 3)}
                  </td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">
                    {item.notes?.split(" - ")[0] || "-"}
                  </td>
                  <td className="px-4 py-3 text-sm">{item.user.fullName}</td>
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
          <span className="px-4 py-2">صفحة {currentPage} من {totalPages}</span>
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

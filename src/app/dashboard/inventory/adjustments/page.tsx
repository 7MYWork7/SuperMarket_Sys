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
  ArrowUp,
  ArrowDown,
  History,
} from "lucide-react";
import { formatCurrency, formatNumber, decimalToNumber } from "@/lib/utils";

interface Adjustment {
  id: string;
  productId: string;
  warehouseId: string;
  quantity: number;
  quantityBefore: number;
  quantityAfter: number;
  unitCost: number | null;
  totalCost: number | null;
  notes: string | null;
  createdAt: string;
  product: {
    id: string;
    nameAr: string;
    sku: string;
    barcode?: string;
    unit: { nameAr: string };
  };
  warehouse: {
    id: string;
    nameAr: string;
    code: string;
  };
  user: {
    id: string;
    fullName: string;
  };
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
  barcode?: string;
  costPrice: number;
  unit: { nameAr: string };
}

interface Stock {
  id: string;
  productId: string;
  warehouseId: string;
  quantity: number;
  availableQuantity: number;
  product: Product;
  warehouse: Warehouse;
}

export default function AdjustmentsPage() {
  const { data: session } = useSession();
  const [adjustments, setAdjustments] = useState<Adjustment[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [stock, setStock] = useState<Stock[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedWarehouse, setSelectedWarehouse] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [showForm, setShowForm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [form, setForm] = useState({
    productId: "",
    warehouseId: "",
    quantity: "",
    reason: "",
    notes: "",
  });

  const fetchAdjustments = async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({
        page: currentPage.toString(),
        limit: "20",
      });
      if (selectedWarehouse) params.set("warehouseId", selectedWarehouse);

      const res = await fetch(`/api/inventory/adjustments?${params}`);
      const data = await res.json();
      setAdjustments(data.adjustments || []);
      setTotalPages(data.pagination?.totalPages || 1);
    } catch {
      toast.error("فشل في جلب تسويات المخزون");
    } finally {
      setIsLoading(false);
    }
  };

  const fetchFormData = async () => {
    try {
      const [whRes, prodRes, stockRes] = await Promise.all([
        fetch("/api/warehouses"),
        fetch("/api/products?limit=500"),
        fetch("/api/inventory?limit=1000"),
      ]);
      const whData = await whRes.json();
      const prodData = await prodRes.json();
      const stockData = await stockRes.json();
      setWarehouses(whData.warehouses || []);
      setProducts(prodData.products || []);
      setStock(stockData.stock || []);
    } catch {
      toast.error("فشل في جلب البيانات");
    }
  };

  useEffect(() => {
    if (session) fetchAdjustments();
  }, [session, currentPage, selectedWarehouse]);

  useEffect(() => {
    if (showForm) fetchFormData();
  }, [showForm]);

  const filteredAdjustments = adjustments.filter(
    (a) =>
      !searchTerm ||
      a.product.nameAr.includes(searchTerm) ||
      a.product.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.user.fullName.includes(searchTerm)
  );

  const getAvailableQty = (productId: string, warehouseId: string) => {
    const s = stock.find(
      (st) => st.productId === productId && st.warehouseId === warehouseId
    );
    return s ? decimalToNumber(s.availableQuantity) : 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.productId || !form.warehouseId || !form.quantity) {
      toast.error("يرجى ملء جميع الحقول المطلوبة");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/inventory/adjustments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: form.productId,
          warehouseId: form.warehouseId,
          quantity: Number(form.quantity),
          reason: form.reason || undefined,
          notes: form.notes || undefined,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "فشل في تعديل المخزون");
      }

      toast.success("تم تعديل المخزون بنجاح");
      setShowForm(false);
      setForm({ productId: "", warehouseId: "", quantity: "", reason: "", notes: "" });
      fetchAdjustments();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في تعديل المخزون");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">تسويات المخزون</h1>
          <p className="text-muted-foreground">
            إضافة أو خصم كميات من المخزون مع تسجيل السبب
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchAdjustments}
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
            تسوية جديدة
          </button>
        </div>
      </div>

      {/* Adjustment Form */}
      {showForm && (
        <div className="bg-card rounded-xl p-6 shadow-sm border">
          <h2 className="text-lg font-semibold mb-4">تسجيل تسوية جديدة</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">المستودع *</label>
                <select
                  value={form.warehouseId}
                  onChange={(e) =>
                    setForm({ ...form, warehouseId: e.target.value, productId: "" })
                  }
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                >
                  <option value="">اختر المستودع</option>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.nameAr}
                    </option>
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
                      <option key={s.product.id} value={s.product.id}>
                        {s.product.nameAr} - الكمية: {formatNumber(decimalToNumber(s.availableQuantity), 3)}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">
                  الكمية (موجب للإضافة، سالب للخصم) *
                </label>
                <input
                  type="number"
                  step="0.001"
                  value={form.quantity}
                  onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="مثال: 10 أو -5"
                  required
                />
                {form.productId && form.warehouseId && (
                  <p className="text-sm text-muted-foreground mt-1">
                    الكمية الحالية: {formatNumber(getAvailableQty(form.productId, form.warehouseId), 3)}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">سبب التسوية</label>
                <select
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="">اختر السبب</option>
                  <option value="جرد">جرد فعلي</option>
                  <option value="تلف">تلف</option>
                  <option value="انتهاء صلاحية">انتهاء الصلاحية</option>
                  <option value="خطأ إدخال">خطأ إدخال</option>
                  <option value="إضافة افتتاحية">إضافة افتتاحية</option>
                  <option value="أخرى">أخرى</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium mb-1">ملاحظات</label>
                <textarea
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  rows={2}
                  placeholder="ملاحظات إضافية..."
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
              >
                {isSubmitting ? "جاري الحفظ..." : "حفظ التسوية"}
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

      {/* Filters */}
      <div className="bg-card rounded-xl p-6 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="بحث بالمنتج، SKU..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <select
            value={selectedWarehouse}
            onChange={(e) => {
              setSelectedWarehouse(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="">جميع المستودعات</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.nameAr}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Adjustments Table */}
      <div className="bg-card rounded-xl shadow-sm overflow-hidden">
        <table className="w-full">
          <thead className="bg-muted">
            <tr>
              <th className="px-4 py-3 text-right text-sm font-semibold">التاريخ</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">المنتج</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">المستودع</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">الكمية</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">قبل</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">بعد</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">السبب</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">المستخدم</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center">
                  <div className="flex items-center justify-center gap-2">
                    <RefreshCw className="w-5 h-5 animate-spin" />
                    جاري التحميل...
                  </div>
                </td>
              </tr>
            ) : filteredAdjustments.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                  لا توجد تسويات
                </td>
              </tr>
            ) : (
              filteredAdjustments.map((adj) => (
                <tr
                  key={adj.id}
                  className="border-t hover:bg-muted/50 transition-colors"
                >
                  <td className="px-4 py-3 text-sm">
                    {new Date(adj.createdAt).toLocaleDateString("ar-EG")}
                  </td>
                  <td className="px-4 py-3">
                    <div>
                      <p className="font-medium text-sm">{adj.product.nameAr}</p>
                      <p className="text-xs text-muted-foreground">{adj.product.sku}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm">{adj.warehouse.nameAr}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`flex items-center gap-1 font-medium ${
                        adj.quantity > 0 ? "text-green-600" : "text-red-600"
                      }`}
                    >
                      {adj.quantity > 0 ? (
                        <ArrowUp className="w-4 h-4" />
                      ) : (
                        <ArrowDown className="w-4 h-4" />
                      )}
                      {adj.quantity > 0 ? "+" : ""}
                      {formatNumber(adj.quantity, 3)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {formatNumber(adj.quantityBefore, 3)}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {formatNumber(adj.quantityAfter, 3)}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {adj.notes?.split("سبب: ")[1]?.split(" - ")[0] || "-"}
                  </td>
                  <td className="px-4 py-3 text-sm">{adj.user.fullName}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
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

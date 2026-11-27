"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  Gift,
  Plus,
  RefreshCw,
  Edit2,
  Trash2,
  Power,
  Search,
  Clock,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { decimalToNumber, formatCurrency, formatDateTime } from "@/lib/utils";
import { getLocalDateString } from "@/lib/date-utils";

type PromotionType = "PERCENTAGE" | "FIXED_AMOUNT" | "BUY_X_GET_Y" | "BUNDLE_PRICE";

interface PromotionItem {
  id: string;
  name: string;
  nameAr: string;
  code?: string | null;
  type: PromotionType;
  value: number;
  minQuantity: number;
  minPurchase: number;
  maxDiscount?: number | null;
  productId?: string | null;
  categoryId?: string | null;
  startDate: string;
  endDate: string;
  isActive: boolean;
  priority: number;
  notes?: string | null;
  product?: { id: string; nameAr: string; sku: string } | null;
  category?: { id: string; nameAr: string } | null;
}

const TYPE_LABELS: Record<PromotionType, string> = {
  PERCENTAGE: "خصم نسبة %",
  FIXED_AMOUNT: "خصم مبلغ ثابت",
  BUY_X_GET_Y: "اشتري X واحصل على Y مجاناً",
  BUNDLE_PRICE: "سعر باقة / عرض كمية",
};

export default function PromotionsPage() {
  const { data: session } = useSession();
  const [promotions, setPromotions] = useState<PromotionItem[]>([]);
  const [products, setProducts] = useState<Array<{ id: string; nameAr: string; sku: string }>>([]);
  const [categories, setCategories] = useState<Array<{ id: string; nameAr: string }>>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const today = getLocalDateString();
  const nextMonthDate = new Date();
  nextMonthDate.setDate(nextMonthDate.getDate() + 30);
  const defaultEnd = getLocalDateString(nextMonthDate);

  const [form, setForm] = useState({
    nameAr: "",
    name: "",
    code: "",
    type: "PERCENTAGE" as PromotionType,
    scope: "all" as "all" | "category" | "product",
    productId: "",
    categoryId: "",
    value: "10",
    minQuantity: "1",
    minPurchase: "0",
    maxDiscount: "",
    startDate: today,
    endDate: defaultEnd,
    priority: "0",
    isActive: true,
    notes: "",
  });

  const fetchPromotions = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({ limit: "100" });
      if (searchTerm.trim()) params.set("search", searchTerm.trim());
      const res = await fetch(`/api/promotions?${params.toString()}`);
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setPromotions(data.promotions || []);
    } catch {
      toast.error("فشل في جلب العروض الترويجية");
    } finally {
      setIsLoading(false);
    }
  }, [searchTerm]);

  const fetchLookups = useCallback(async () => {
    try {
      const [prodRes, catRes] = await Promise.all([
        fetch("/api/products?limit=200&isActive=true"),
        fetch("/api/categories"),
      ]);
      if (prodRes.ok) {
        const pd = await prodRes.json();
        setProducts(pd.products || []);
      }
      if (catRes.ok) {
        const cd = await catRes.json();
        setCategories(cd.categories || []);
      }
    } catch {
      // Ignore lookup errors
    }
  }, []);

  useEffect(() => {
    if (session) fetchPromotions();
  }, [session, fetchPromotions]);

  useEffect(() => {
    if (showForm && products.length === 0) {
      fetchLookups();
    }
  }, [showForm, products.length, fetchLookups]);

  const resetForm = () => {
    setForm({
      nameAr: "",
      name: "",
      code: "",
      type: "PERCENTAGE",
      scope: "all",
      productId: "",
      categoryId: "",
      value: "10",
      minQuantity: "1",
      minPurchase: "0",
      maxDiscount: "",
      startDate: today,
      endDate: defaultEnd,
      priority: "0",
      isActive: true,
      notes: "",
    });
    setEditingId(null);
    setShowForm(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nameAr.trim() || !form.startDate || !form.endDate) {
      toast.error("يرجى تعبئة الحقول المطلوبة");
      return;
    }

    setIsSubmitting(true);
    try {
      const url = editingId ? `/api/promotions/${editingId}` : "/api/promotions";
      const method = editingId ? "PATCH" : "POST";

      const payload = {
        nameAr: form.nameAr.trim(),
        name: form.name.trim() || form.nameAr.trim(),
        code: form.code.trim() || null,
        type: form.type,
        value: Number(form.value || 0),
        minQuantity: Number(form.minQuantity || 1),
        minPurchase: Number(form.minPurchase || 0),
        maxDiscount: form.maxDiscount.trim() ? Number(form.maxDiscount) : null,
        productId: form.scope === "product" ? form.productId || null : null,
        categoryId: form.scope === "category" ? form.categoryId || null : null,
        startDate: form.startDate,
        endDate: form.endDate,
        priority: parseInt(form.priority || "0", 10) || 0,
        isActive: form.isActive,
        notes: form.notes.trim() || null,
      };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل في حفظ العرض");

      toast.success(editingId ? "تم تحديث العرض الترويجي" : "تم إنشاء العرض الترويجي");
      resetForm();
      fetchPromotions();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في الحفظ");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = (promo: PromotionItem) => {
    setForm({
      nameAr: promo.nameAr,
      name: promo.name,
      code: promo.code || "",
      type: promo.type,
      scope: promo.productId ? "product" : promo.categoryId ? "category" : "all",
      productId: promo.productId || "",
      categoryId: promo.categoryId || "",
      value: decimalToNumber(promo.value).toString(),
      minQuantity: decimalToNumber(promo.minQuantity).toString(),
      minPurchase: decimalToNumber(promo.minPurchase).toString(),
      maxDiscount:
        promo.maxDiscount !== null && promo.maxDiscount !== undefined
          ? decimalToNumber(promo.maxDiscount).toString()
          : "",
      startDate: promo.startDate.slice(0, 10),
      endDate: promo.endDate.slice(0, 10),
      priority: String(promo.priority || 0),
      isActive: promo.isActive,
      notes: promo.notes || "",
    });
    setEditingId(promo.id);
    setShowForm(true);
  };

  const handleToggleActive = async (promo: PromotionItem) => {
    try {
      const res = await fetch(`/api/promotions/${promo.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !promo.isActive }),
      });
      if (!res.ok) throw new Error("فشل التحديث");
      toast.success(promo.isActive ? "تم تعطيل العرض" : "تم تفعيل العرض");
      fetchPromotions();
    } catch {
      toast.error("فشل في تغيير حالة العرض");
    }
  };

  const handleDelete = async (promo: PromotionItem) => {
    if (!confirm(`هل أنت متأكد من حذف عرض "${promo.nameAr}"؟`)) return;
    try {
      const res = await fetch(`/api/promotions/${promo.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("فشل الحذف");
      toast.success("تم حذف العرض الترويجي");
      fetchPromotions();
    } catch {
      toast.error("فشل في حذف العرض الترويجي");
    }
  };

  const now = new Date();
  const activeCount = promotions.filter(
    (p) => p.isActive && new Date(p.startDate) <= now && new Date(p.endDate) >= now
  ).length;
  const upcomingCount = promotions.filter(
    (p) => p.isActive && new Date(p.startDate) > now
  ).length;
  const endedOrDisabledCount = promotions.length - activeCount - upcomingCount;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            العروض الترويجية والخصومات
          </h1>
          <p className="text-muted-foreground">
            إدارة العروض التلقائية لمنتجات وفئات السوبر ماركت (نسب، باقات، اشتري X واحصل Y)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchPromotions}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted text-sm"
          >
            <RefreshCw className="w-4 h-4" />
            تحديث
          </button>
          <button
            onClick={() => {
              if (showForm) resetForm();
              else {
                resetForm();
                setShowForm(true);
              }
            }}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 text-sm"
          >
            <Plus className="w-4 h-4" />
            عرض ترويجي جديد
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-card rounded-xl p-5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">عروض سارية حالياً</p>
            <p className="text-2xl font-bold text-green-600">{activeCount}</p>
          </div>
          <div className="p-3 bg-green-100 rounded-lg">
            <CheckCircle2 className="w-6 h-6 text-green-600" />
          </div>
        </div>
        <div className="bg-card rounded-xl p-5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">عروض مجدولة قادمة</p>
            <p className="text-2xl font-bold text-blue-600">{upcomingCount}</p>
          </div>
          <div className="p-3 bg-blue-100 rounded-lg">
            <Clock className="w-6 h-6 text-blue-600" />
          </div>
        </div>
        <div className="bg-card rounded-xl p-5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">منتهية / معطلة</p>
            <p className="text-2xl font-bold text-muted-foreground">
              {endedOrDisabledCount}
            </p>
          </div>
          <div className="p-3 bg-muted rounded-lg">
            <XCircle className="w-6 h-6 text-muted-foreground" />
          </div>
        </div>
      </div>

      {showForm && (
        <div className="bg-card rounded-xl p-6 shadow-sm border">
          <h2 className="text-lg font-semibold mb-4">
            {editingId ? "تعديل عرض ترويجي" : "إنشاء عرض ترويجي جديد"}
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">
                  اسم العرض بالعربي *
                </label>
                <input
                  type="text"
                  value={form.nameAr}
                  onChange={(e) => setForm({ ...form, nameAr: e.target.value })}
                  placeholder="مثال: عرض نهاية الأسبوع - خصم 15%"
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">
                  نوع العرض *
                </label>
                <select
                  value={form.type}
                  onChange={(e) => {
                    const nextType = e.target.value as PromotionType;
                    setForm({
                      ...form,
                      type: nextType,
                      scope:
                        (nextType === "BUY_X_GET_Y" ||
                          nextType === "BUNDLE_PRICE") &&
                        form.scope === "all"
                          ? "product"
                          : form.scope,
                    });
                  }}
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                >
                  <option value="PERCENTAGE">خصم نسبة %</option>
                  <option value="FIXED_AMOUNT">خصم مبلغ ثابت</option>
                  <option value="BUY_X_GET_Y">اشتري X واحصل على Y مجاناً</option>
                  <option value="BUNDLE_PRICE">سعر باقة محددة</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">
                  نطاق التطبيق
                </label>
                <select
                  value={form.scope}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      scope: e.target.value as "all" | "category" | "product",
                    })
                  }
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                >
                  {form.type !== "BUY_X_GET_Y" &&
                    form.type !== "BUNDLE_PRICE" && (
                      <option value="all">على كامل الفاتورة</option>
                    )}
                  <option value="category">على فئة منتجات</option>
                  <option value="product">على منتج محدد</option>
                </select>
              </div>

              {form.scope === "product" && (
                <div>
                  <label className="block text-sm font-medium mb-1">
                    المنتج المستهدف *
                  </label>
                  <select
                    value={form.productId}
                    onChange={(e) =>
                      setForm({ ...form, productId: e.target.value })
                    }
                    className="w-full px-3 py-2 border rounded-lg text-sm"
                    required
                  >
                    <option value="">اختر المنتج</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nameAr} ({p.sku})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {form.scope === "category" && (
                <div>
                  <label className="block text-sm font-medium mb-1">
                    الفئة المستهدفة *
                  </label>
                  <select
                    value={form.categoryId}
                    onChange={(e) =>
                      setForm({ ...form, categoryId: e.target.value })
                    }
                    className="w-full px-3 py-2 border rounded-lg text-sm"
                    required
                  >
                    <option value="">اختر الفئة</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nameAr}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium mb-1">
                  {form.type === "PERCENTAGE"
                    ? "نسبة الخصم (%) *"
                    : form.type === "BUY_X_GET_Y"
                      ? "عدد الوحدات المجانية (Y) *"
                      : form.type === "BUNDLE_PRICE"
                        ? "سعر الباقة الإجمالي *"
                        : "قيمة الخصم الثابت *"}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.value}
                  onChange={(e) => setForm({ ...form, value: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">
                  {form.type === "BUY_X_GET_Y"
                    ? "كمية الشراء المطلوبة (X)"
                    : form.type === "BUNDLE_PRICE"
                      ? "عدد وحدات الباقة"
                      : "الحد الأدنى للكمية"}
                </label>
                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  value={form.minQuantity}
                  onChange={(e) =>
                    setForm({ ...form, minQuantity: e.target.value })
                  }
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                />
              </div>

              {form.scope === "all" && (
                <div>
                  <label className="block text-sm font-medium mb-1">
                    الحد الأدنى لقيمة الفاتورة
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.minPurchase}
                    onChange={(e) =>
                      setForm({ ...form, minPurchase: e.target.value })
                    }
                    className="w-full px-3 py-2 border rounded-lg text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium mb-1">
                  أقصى قيمة خصم (اختياري)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.maxDiscount}
                  onChange={(e) =>
                    setForm({ ...form, maxDiscount: e.target.value })
                  }
                  placeholder="بدون حد"
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">
                  تاريخ البداية *
                </label>
                <input
                  type="date"
                  value={form.startDate}
                  onChange={(e) =>
                    setForm({ ...form, startDate: e.target.value })
                  }
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">
                  تاريخ النهاية *
                </label>
                <input
                  type="date"
                  value={form.endDate}
                  onChange={(e) =>
                    setForm({ ...form, endDate: e.target.value })
                  }
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">
                  كود العرض (اختياري)
                </label>
                <input
                  type="text"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">الأولوية</label>
                <input
                  type="number"
                  value={form.priority}
                  onChange={(e) =>
                    setForm({ ...form, priority: e.target.value })
                  }
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                />
              </div>

              <div className="flex items-center pt-6">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) =>
                      setForm({ ...form, isActive: e.target.checked })
                    }
                    className="w-4 h-4"
                  />
                  عرض نشط
                </label>
              </div>
            </div>

            <div className="flex gap-2 pt-3 border-t">
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50 text-sm"
              >
                {isSubmitting ? "جاري الحفظ..." : editingId ? "تحديث" : "إضافة"}
              </button>
              <button
                type="button"
                onClick={resetForm}
                className="px-6 py-2 border rounded-lg hover:bg-muted text-sm"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Search */}
      <div className="bg-card rounded-xl p-4 shadow-sm">
        <div className="relative max-w-md">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="بحث باسم العرض أو الكود..."
            className="w-full pr-10 pl-4 py-2 border rounded-lg text-sm"
          />
        </div>
      </div>

      {/* Promotions Table */}
      <div className="bg-card rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted">
              <tr>
                <th className="px-4 py-3 text-right font-semibold">العرض</th>
                <th className="px-4 py-3 text-right font-semibold">النوع</th>
                <th className="px-4 py-3 text-right font-semibold">النطاق</th>
                <th className="px-4 py-3 text-right font-semibold">التفاصيل</th>
                <th className="px-4 py-3 text-right font-semibold">الفترة</th>
                <th className="px-4 py-3 text-right font-semibold">الحالة</th>
                <th className="px-4 py-3 text-right font-semibold">الإجراءات</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto" />
                  </td>
                </tr>
              ) : promotions.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-muted-foreground"
                  >
                    لا توجد عروض ترويجية
                  </td>
                </tr>
              ) : (
                promotions.map((promo) => {
                  const isLive =
                    promo.isActive &&
                    new Date(promo.startDate) <= now &&
                    new Date(promo.endDate) >= now;
                  return (
                    <tr key={promo.id} className="border-t hover:bg-muted/50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Gift className="w-4 h-4 text-primary shrink-0" />
                          <div>
                            <p className="font-medium">{promo.nameAr}</p>
                            {promo.code && (
                              <p className="text-xs font-mono text-muted-foreground">
                                {promo.code}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {TYPE_LABELS[promo.type] || promo.type}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {promo.product
                          ? `منتج: ${promo.product.nameAr}`
                          : promo.category
                            ? `فئة: ${promo.category.nameAr}`
                            : "كامل الفاتورة"}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {promo.type === "PERCENTAGE" &&
                          `خصم ${decimalToNumber(promo.value)}%`}
                        {promo.type === "FIXED_AMOUNT" &&
                          `خصم ${formatCurrency(decimalToNumber(promo.value))}`}
                        {promo.type === "BUY_X_GET_Y" &&
                          `اشتري ${decimalToNumber(promo.minQuantity)} واحصل على ${decimalToNumber(promo.value)} مجاناً`}
                        {promo.type === "BUNDLE_PRICE" &&
                          `${decimalToNumber(promo.minQuantity)} بسعر ${formatCurrency(decimalToNumber(promo.value))}`}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        <div>من: {formatDateTime(promo.startDate)}</div>
                        <div>إلى: {formatDateTime(promo.endDate)}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs ${
                            isLive
                              ? "bg-green-100 text-green-700"
                              : promo.isActive
                                ? "bg-blue-100 text-blue-700"
                                : "bg-gray-100 text-gray-700"
                          }`}
                        >
                          {isLive ? "ساري" : promo.isActive ? "مجدول / منتهي" : "معطل"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleToggleActive(promo)}
                            className="p-1.5 text-muted-foreground hover:text-primary hover:bg-muted rounded"
                            title={promo.isActive ? "تعطيل" : "تفعيل"}
                          >
                            <Power className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleEdit(promo)}
                            className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded"
                            title="تعديل"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(promo)}
                            className="p-1.5 text-muted-foreground hover:text-red-600 hover:bg-red-50 rounded"
                            title="حذف"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

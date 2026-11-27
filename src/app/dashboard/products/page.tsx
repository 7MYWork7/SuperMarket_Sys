"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Search,
  Plus,
  RefreshCw,
  Edit2,
  Trash2,
  Package,
  ChevronLeft,
  ChevronRight,
  Tags,
  Upload,
  Barcode,
  X,
} from "lucide-react";
import { formatCurrency, formatNumber, decimalToNumber } from "@/lib/utils";
import { useStoreSettings } from "@/components/providers/settings-provider";

interface ProductBarcodeItem {
  id: string;
  barcode: string;
}

interface ProductUnitItem {
  id?: string;
  unitId: string;
  conversionFactor: number;
  sellingPrice: number;
  wholesalePrice?: number | null;
  barcode?: string | null;
  unit?: { id: string; nameAr: string };
}

interface Product {
  id: string;
  sku: string;
  name: string;
  nameAr: string;
  barcode?: string | null;
  costPrice: number;
  sellingPrice: number;
  minPrice?: number | null;
  taxRate: number;
  reorderLevel: number;
  trackInventory: boolean;
  trackExpiry: boolean;
  isActive: boolean;
  createdAt: string;
  category: { id: string; nameAr: string };
  brand?: { id: string; nameAr: string } | null;
  unit: { id: string; nameAr: string };
  barcodes?: ProductBarcodeItem[];
  productUnits?: ProductUnitItem[];
}

interface Category {
  id: string;
  nameAr: string;
}

interface Brand {
  id: string;
  nameAr: string;
}

interface Unit {
  id: string;
  nameAr: string;
  isDecimal: boolean;
  conversionRate: number;
}

export default function ProductsPage() {
  const { data: session } = useSession();
  const { settings } = useStoreSettings();
  const defaultTaxRate = settings.taxRate || "14";

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [form, setForm] = useState({
    name: "",
    nameAr: "",
    sku: "",
    barcode: "",
    categoryId: "",
    brandId: "",
    unitId: "",
    costPrice: "",
    sellingPrice: "",
    minPrice: "",
    taxRate: defaultTaxRate,
    reorderLevel: "0",
    trackInventory: true,
    trackExpiry: false,
    isActive: true,
  });

  const [additionalBarcodes, setAdditionalBarcodes] = useState<string[]>([]);
  const [newExtraBarcode, setNewExtraBarcode] = useState("");
  const [productUnitsForm, setProductUnitsForm] = useState<
    Array<{
      unitId: string;
      conversionFactor: string;
      sellingPrice: string;
      wholesalePrice: string;
      barcode: string;
    }>
  >([]);

  const fetchProducts = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({
        page: currentPage.toString(),
        limit: "20",
      });
      if (searchTerm) params.set("search", searchTerm);
      if (selectedCategory) params.set("categoryId", selectedCategory);

      const res = await fetch(`/api/products?${params}`);
      const data = await res.json();
      setProducts(data.products || []);
      setTotalPages(data.pagination?.totalPages || 1);
    } catch {
      toast.error("فشل في جلب المنتجات");
    } finally {
      setIsLoading(false);
    }
  }, [currentPage, searchTerm, selectedCategory]);

  const fetchFormData = async () => {
    try {
      const [catRes, brandRes, unitRes] = await Promise.all([
        fetch("/api/categories"),
        fetch("/api/brands"),
        fetch("/api/units"),
      ]);
      setCategories((await catRes.json()).categories || []);
      setBrands((await brandRes.json()).brands || []);
      setUnits((await unitRes.json()).units || []);
    } catch {
      toast.error("فشل في جلب البيانات");
    }
  };

  useEffect(() => {
    if (session) fetchProducts();
  }, [session, fetchProducts]);

  useEffect(() => {
    if (showForm) fetchFormData();
  }, [showForm]);

  const resetForm = () => {
    setForm({
      name: "",
      nameAr: "",
      sku: "",
      barcode: "",
      categoryId: "",
      brandId: "",
      unitId: "",
      costPrice: "",
      sellingPrice: "",
      minPrice: "",
      taxRate: defaultTaxRate,
      reorderLevel: "0",
      trackInventory: true,
      trackExpiry: false,
      isActive: true,
    });
    setAdditionalBarcodes([]);
    setNewExtraBarcode("");
    setProductUnitsForm([]);
    setEditingId(null);
    setShowForm(false);
  };

  const handleAddExtraBarcode = () => {
    const trimmed = newExtraBarcode.trim();
    if (!trimmed) return;
    if (trimmed === form.barcode.trim() || additionalBarcodes.includes(trimmed)) {
      toast.error("هذا الباركود مضاف بالفعل");
      return;
    }
    setAdditionalBarcodes((prev) => [...prev, trimmed]);
    setNewExtraBarcode("");
  };

  const handleAddProductUnitRow = () => {
    setProductUnitsForm((prev) => [
      ...prev,
      {
        unitId: "",
        conversionFactor: "12",
        sellingPrice: "",
        wholesalePrice: "",
        barcode: "",
      },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !form.nameAr ||
      !form.categoryId ||
      !form.unitId ||
      !form.costPrice ||
      !form.sellingPrice
    ) {
      toast.error("يرجى ملء جميع الحقول المطلوبة");
      return;
    }

    for (const pu of productUnitsForm) {
      if (!pu.unitId || Number(pu.conversionFactor) <= 0 || pu.sellingPrice === "") {
        toast.error("يرجى استكمال بيانات الوحدات الإضافية بشكل صحيح");
        return;
      }
      if (pu.unitId === form.unitId) {
        toast.error("لا يمكن اختيار الوحدة الأساسية ضمن الوحدات الإضافية");
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const url = editingId ? `/api/products/${editingId}` : "/api/products";
      const method = editingId ? "PUT" : "POST";

      const body = {
        name: form.name || form.nameAr,
        nameAr: form.nameAr,
        sku: form.sku.trim() || `SKU-${Date.now()}`,
        barcode: form.barcode.trim() || null,
        categoryId: form.categoryId,
        brandId: form.brandId || null,
        unitId: form.unitId,
        costPrice: Number(form.costPrice),
        sellingPrice: Number(form.sellingPrice),
        minPrice: form.minPrice.trim() ? Number(form.minPrice) : null,
        taxRate: Number(form.taxRate || 0),
        reorderLevel: Number(form.reorderLevel || 0),
        trackInventory: form.trackInventory,
        trackExpiry: form.trackExpiry,
        isActive: form.isActive,
        additionalBarcodes,
        productUnits: productUnitsForm.map((pu) => ({
          unitId: pu.unitId,
          conversionFactor: Number(pu.conversionFactor),
          sellingPrice: Number(pu.sellingPrice),
          wholesalePrice: pu.wholesalePrice.trim()
            ? Number(pu.wholesalePrice)
            : null,
          barcode: pu.barcode.trim() || null,
          isDefault: false,
        })),
      };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "فشل في الحفظ");
      }

      toast.success(editingId ? "تم تحديث المنتج" : "تم إنشاء المنتج بنجاح");
      resetForm();
      fetchProducts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في الحفظ");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = (product: Product) => {
    setForm({
      name: product.name,
      nameAr: product.nameAr,
      sku: product.sku,
      barcode: product.barcode || "",
      categoryId: product.category.id,
      brandId: product.brand?.id || "",
      unitId: product.unit.id,
      costPrice: decimalToNumber(product.costPrice).toString(),
      sellingPrice: decimalToNumber(product.sellingPrice).toString(),
      minPrice:
        product.minPrice !== null && product.minPrice !== undefined
          ? decimalToNumber(product.minPrice).toString()
          : "",
      taxRate: decimalToNumber(product.taxRate).toString(),
      reorderLevel: product.reorderLevel.toString(),
      trackInventory: product.trackInventory,
      trackExpiry: Boolean(product.trackExpiry),
      isActive: product.isActive,
    });
    setAdditionalBarcodes(
      (product.barcodes || []).map((b) => b.barcode)
    );
    setProductUnitsForm(
      (product.productUnits || []).map((pu) => ({
        unitId: pu.unitId,
        conversionFactor: decimalToNumber(pu.conversionFactor).toString(),
        sellingPrice: decimalToNumber(pu.sellingPrice).toString(),
        wholesalePrice:
          pu.wholesalePrice !== null && pu.wholesalePrice !== undefined
            ? decimalToNumber(pu.wholesalePrice).toString()
            : "",
        barcode: pu.barcode || "",
      }))
    );
    setEditingId(product.id);
    setShowForm(true);
  };

  const handleDelete = async (product: Product) => {
    if (!confirm(`هل أنت متأكد من حذف "${product.nameAr}"؟`)) return;
    try {
      const res = await fetch(`/api/products/${product.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error);
      }
      toast.success(data.message || "تم حذف المنتج");
      fetchProducts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في الحذف");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">إدارة المنتجات</h1>
          <p className="text-muted-foreground">
            إضافة وتعديل المنتجات والباركودات والوحدات المتعددة
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/dashboard/products/labels"
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted transition-colors text-sm"
          >
            <Tags className="w-4 h-4" />
            ملصقات الباركود
          </Link>
          <Link
            href="/dashboard/products/import"
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted transition-colors text-sm"
          >
            <Upload className="w-4 h-4" />
            استيراد جماعي
          </Link>
          <button
            onClick={fetchProducts}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted transition-colors text-sm"
          >
            <RefreshCw className="w-4 h-4" />
            تحديث
          </button>
          <button
            onClick={() => {
              if (showForm) {
                resetForm();
              } else {
                resetForm();
                setShowForm(true);
              }
            }}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors text-sm"
          >
            <Plus className="w-4 h-4" />
            منتج جديد
          </button>
        </div>
      </div>

      {showForm && (
        <div className="bg-card rounded-xl p-6 shadow-sm border">
          <h2 className="text-lg font-semibold mb-4">
            {editingId ? "تعديل المنتج" : "إضافة منتج جديد"}
          </h2>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">
                  اسم المنتج بالعربي *
                </label>
                <input
                  type="text"
                  value={form.nameAr}
                  onChange={(e) => setForm({ ...form, nameAr: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">
                  اسم المنتج بالإنجليزي
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">
                  SKU (يُولّد تلقائياً إذا تُرك فارغاً)
                </label>
                <input
                  type="text"
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">
                  الباركود الرئيسي
                </label>
                <input
                  type="text"
                  value={form.barcode}
                  onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">الفئة *</label>
                <select
                  value={form.categoryId}
                  onChange={(e) =>
                    setForm({ ...form, categoryId: e.target.value })
                  }
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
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
              <div>
                <label className="block text-sm font-medium mb-1">
                  العلامة التجارية
                </label>
                <select
                  value={form.brandId}
                  onChange={(e) => setForm({ ...form, brandId: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="">بدون علامة</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.nameAr}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">
                  وحدة القياس الأساسية *
                </label>
                <select
                  value={form.unitId}
                  onChange={(e) => setForm({ ...form, unitId: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                >
                  <option value="">اختر الوحدة</option>
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nameAr} ({u.isDecimal ? "عشري" : "صحيح"})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">
                  سعر التكلفة *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.costPrice}
                  onChange={(e) =>
                    setForm({ ...form, costPrice: e.target.value })
                  }
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">
                  سعر البيع *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.sellingPrice}
                  onChange={(e) =>
                    setForm({ ...form, sellingPrice: e.target.value })
                  }
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">
                  الحد الأدنى للسعر (Min Price)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.minPrice}
                  onChange={(e) =>
                    setForm({ ...form, minPrice: e.target.value })
                  }
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">
                  نسبة الضريبة %
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={form.taxRate}
                  onChange={(e) => setForm({ ...form, taxRate: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">
                  مستوى إعادة الطلب
                </label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  value={form.reorderLevel}
                  onChange={(e) =>
                    setForm({ ...form, reorderLevel: e.target.value })
                  }
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div className="flex flex-wrap items-center gap-4 pt-6 md:col-span-2 lg:col-span-3">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.trackInventory}
                    onChange={(e) =>
                      setForm({ ...form, trackInventory: e.target.checked })
                    }
                    className="w-4 h-4"
                  />
                  <span className="text-sm">تتبع المخزون</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.trackExpiry}
                    onChange={(e) =>
                      setForm({ ...form, trackExpiry: e.target.checked })
                    }
                    className="w-4 h-4"
                  />
                  <span className="text-sm">تتبع تاريخ الصلاحية</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) =>
                      setForm({ ...form, isActive: e.target.checked })
                    }
                    className="w-4 h-4"
                  />
                  <span className="text-sm">نشط</span>
                </label>
              </div>
            </div>

            {/* Additional Barcodes Section */}
            <div className="border-t pt-4 space-y-3">
              <div className="flex items-center gap-2">
                <Barcode className="w-4 h-4 text-primary" />
                <h3 className="font-medium text-sm">
                  باركودات إضافية لنفس الصنف (ProductBarcode)
                </h3>
              </div>
              <div className="flex gap-2 max-w-md">
                <input
                  type="text"
                  value={newExtraBarcode}
                  onChange={(e) => setNewExtraBarcode(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddExtraBarcode();
                    }
                  }}
                  placeholder="أدخل باركود إضافي واضغط إضافة..."
                  className="flex-1 px-3 py-1.5 border rounded-lg text-sm"
                />
                <button
                  type="button"
                  onClick={handleAddExtraBarcode}
                  className="px-3 py-1.5 bg-secondary hover:bg-secondary/80 rounded-lg text-sm"
                >
                  إضافة
                </button>
              </div>
              {additionalBarcodes.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {additionalBarcodes.map((bc) => (
                    <span
                      key={bc}
                      className="inline-flex items-center gap-1.5 px-3 py-1 bg-muted rounded-full text-xs font-mono"
                    >
                      {bc}
                      <button
                        type="button"
                        onClick={() =>
                          setAdditionalBarcodes((prev) =>
                            prev.filter((item) => item !== bc)
                          )
                        }
                        className="text-red-500 hover:text-red-700"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Multi-Units & Prices Section */}
            <div className="border-t pt-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-medium text-sm">
                    وحدات بيع وأسعار إضافية (مثل: دستة / كرتونة)
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    تتيح بيع وشراء المنتج بأكثر من وحدة بأسعار وباركودات مستقلة مع خصم تلقائي من المخزون الأساسي
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddProductUnitRow}
                  className="flex items-center gap-1 px-3 py-1.5 bg-secondary hover:bg-secondary/80 rounded-lg text-sm"
                >
                  <Plus className="w-4 h-4" />
                  إضافة وحدة بيع
                </button>
              </div>

              {productUnitsForm.length > 0 && (
                <div className="overflow-x-auto border rounded-lg">
                  <table className="w-full text-sm">
                    <thead className="bg-muted">
                      <tr>
                        <th className="px-3 py-2 text-right font-semibold">الوحدة</th>
                        <th className="px-3 py-2 text-right font-semibold">
                          معامل التحويل (كم وحدة أساسية)
                        </th>
                        <th className="px-3 py-2 text-right font-semibold">
                          سعر البيع
                        </th>
                        <th className="px-3 py-2 text-right font-semibold">
                          سعر الجملة
                        </th>
                        <th className="px-3 py-2 text-right font-semibold">
                          باركود الوحدة
                        </th>
                        <th className="px-3 py-2 text-right font-semibold"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {productUnitsForm.map((pu, idx) => (
                        <tr key={idx} className="border-t">
                          <td className="px-3 py-2">
                            <select
                              value={pu.unitId}
                              onChange={(e) =>
                                setProductUnitsForm((prev) =>
                                  prev.map((row, rIdx) =>
                                    rIdx === idx
                                      ? { ...row, unitId: e.target.value }
                                      : row
                                  )
                                )
                              }
                              className="w-full px-2 py-1.5 border rounded text-sm"
                            >
                              <option value="">اختر الوحدة</option>
                              {units
                                .filter((u) => u.id !== form.unitId)
                                .map((u) => (
                                  <option key={u.id} value={u.id}>
                                    {u.nameAr}
                                  </option>
                                ))}
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              step="0.001"
                              min="0.001"
                              value={pu.conversionFactor}
                              onChange={(e) =>
                                setProductUnitsForm((prev) =>
                                  prev.map((row, rIdx) =>
                                    rIdx === idx
                                      ? {
                                          ...row,
                                          conversionFactor: e.target.value,
                                        }
                                      : row
                                  )
                                )
                              }
                              className="w-28 px-2 py-1.5 border rounded text-sm"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={pu.sellingPrice}
                              onChange={(e) =>
                                setProductUnitsForm((prev) =>
                                  prev.map((row, rIdx) =>
                                    rIdx === idx
                                      ? { ...row, sellingPrice: e.target.value }
                                      : row
                                  )
                                )
                              }
                              className="w-28 px-2 py-1.5 border rounded text-sm"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={pu.wholesalePrice}
                              onChange={(e) =>
                                setProductUnitsForm((prev) =>
                                  prev.map((row, rIdx) =>
                                    rIdx === idx
                                      ? {
                                          ...row,
                                          wholesalePrice: e.target.value,
                                        }
                                      : row
                                  )
                                )
                              }
                              placeholder="اختياري"
                              className="w-28 px-2 py-1.5 border rounded text-sm"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={pu.barcode}
                              onChange={(e) =>
                                setProductUnitsForm((prev) =>
                                  prev.map((row, rIdx) =>
                                    rIdx === idx
                                      ? { ...row, barcode: e.target.value }
                                      : row
                                  )
                                )
                              }
                              placeholder="باركود خاص بالوحدة"
                              className="w-40 px-2 py-1.5 border rounded text-sm font-mono"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <button
                              type="button"
                              onClick={() =>
                                setProductUnitsForm((prev) =>
                                  prev.filter((_, rIdx) => rIdx !== idx)
                                )
                              }
                              className="p-1.5 text-red-500 hover:bg-red-50 rounded"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 pt-4 border-t">
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
              >
                {isSubmitting ? "جاري الحفظ..." : editingId ? "تحديث" : "إضافة"}
              </button>
              <button
                type="button"
                onClick={resetForm}
                className="px-6 py-2 border rounded-lg hover:bg-muted transition-colors"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Filters */}
      <div className="bg-card rounded-xl p-4 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="relative">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="بحث بالاسم، SKU، أو أي باركود..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pr-10 pl-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <select
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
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

      {/* Products Table */}
      <div className="bg-card rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-muted">
              <tr>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  المنتج
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  الفئة
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  سعر التكلفة
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  سعر البيع
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  الوحدة / الوحدات
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  الحالة
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  الإجراءات
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto" />
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-muted-foreground"
                  >
                    لا توجد منتجات
                  </td>
                </tr>
              ) : (
                products.map((product) => (
                  <tr
                    key={product.id}
                    className="border-t hover:bg-muted/50 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-muted rounded-lg">
                          <Package className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="font-medium text-sm">{product.nameAr}</p>
                          <p className="text-xs text-muted-foreground">
                            {product.sku}
                            {product.barcode && ` | ${product.barcode}`}
                            {product.barcodes && product.barcodes.length > 0
                              ? ` (+${product.barcodes.length} باركود)`
                              : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {product.category.nameAr}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {formatCurrency(decimalToNumber(product.costPrice))}
                    </td>
                    <td className="px-4 py-3 text-sm font-medium">
                      {formatCurrency(decimalToNumber(product.sellingPrice))}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <span>{product.unit.nameAr}</span>
                      {product.productUnits && product.productUnits.length > 0 && (
                        <span className="mr-1.5 px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-xs">
                          +{product.productUnits.length}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-1 rounded-full text-xs ${
                          product.isActive
                            ? "bg-green-100 text-green-700"
                            : "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {product.isActive ? "نشط" : "غير نشط"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleEdit(product)}
                          className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(product)}
                          className="p-2 text-muted-foreground hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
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
            صفحة {formatNumber(currentPage, 0)} من {formatNumber(totalPages, 0)}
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

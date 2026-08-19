"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  Search,
  Plus,
  RefreshCw,
  Edit2,
  Trash2,
  Warehouse,
  Package,
  Star,
  Phone,
  MapPin,
  X,
} from "lucide-react";
import { formatCurrency, decimalToNumber } from "@/lib/utils";

interface WarehouseData {
  id: string;
  name: string;
  nameAr: string;
  code: string;
  address: string | null;
  phone: string | null;
  isActive: boolean;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
  totalProducts: number;
  totalValue: number;
}

const defaultForm = {
  name: "",
  nameAr: "",
  code: "",
  address: "",
  phone: "",
  isDefault: false,
};

export default function WarehousesPage() {
  const { data: session } = useSession();
  const [warehouses, setWarehouses] = useState<WarehouseData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [form, setForm] = useState(defaultForm);

  const fetchWarehouses = async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/warehouses?includeInactive=true");
      const data = await res.json();
      setWarehouses(data.warehouses || []);
    } catch {
      toast.error("فشل في جلب المستودعات");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (session) fetchWarehouses();
  }, [session]);

  const filteredWarehouses = warehouses.filter(
    (w) =>
      !searchTerm ||
      w.nameAr.includes(searchTerm) ||
      w.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      w.code.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const resetForm = () => {
    setForm(defaultForm);
    setEditingId(null);
    setShowForm(false);
  };

  const handleEdit = (wh: WarehouseData) => {
    setForm({
      name: wh.name,
      nameAr: wh.nameAr,
      code: wh.code,
      address: wh.address || "",
      phone: wh.phone || "",
      isDefault: wh.isDefault,
    });
    setEditingId(wh.id);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nameAr || !form.code) {
      toast.error("يرجى ملء جميع الحقول المطلوبة");
      return;
    }

    setIsSubmitting(true);
    try {
      const url = editingId ? `/api/warehouses/${editingId}` : "/api/warehouses";
      const method = editingId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          nameAr: form.nameAr,
          code: form.code,
          address: form.address || undefined,
          phone: form.phone || undefined,
          isDefault: form.isDefault,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "فشل في الحفظ");
      }

      toast.success(editingId ? "تم تحديث المستودع بنجاح" : "تم إنشاء المستودع بنجاح");
      resetForm();
      fetchWarehouses();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في الحفظ");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (wh: WarehouseData) => {
    if (!confirm(`هل أنت متأكد من تعطيل "${wh.nameAr}"؟`)) return;

    try {
      const res = await fetch(`/api/warehouses/${wh.id}`, { method: "DELETE" });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error);
      }
      toast.success("تم تعطيل المستودع بنجاح");
      fetchWarehouses();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في التعطيل");
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">المستودعات</h1>
          <p className="text-muted-foreground">
            إدارة مستودعات التخزين والمخزون
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchWarehouses}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            تحديث
          </button>
          <button
            onClick={() => {
              resetForm();
              setShowForm(!showForm);
            }}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
          >
            <Plus className="w-4 h-4" />
            مستودع جديد
          </button>
        </div>
      </div>

      {/* Create/Edit Form */}
      {showForm && (
        <div className="bg-card rounded-xl p-6 shadow-sm border">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">
              {editingId ? "تعديل المستودع" : "إضافة مستودع جديد"}
            </h2>
            <button onClick={resetForm} className="p-2 hover:bg-muted rounded-lg">
              <X className="w-4 h-4" />
            </button>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">الاسم العربي *</label>
                <input
                  type="text"
                  value={form.nameAr}
                  onChange={(e) => setForm({ ...form, nameAr: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">الاسم الإنجليزي</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">الكود *</label>
                <input
                  type="text"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="مثال: WH-001"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">العنوان</label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">الهاتف</label>
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div className="flex items-center gap-4 pt-6">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isDefault}
                    onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
                    className="w-4 h-4"
                  />
                  <span className="text-sm font-medium">مستودع افتراضي</span>
                </label>
              </div>
            </div>
            <div className="flex items-center gap-2">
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

      {/* Search */}
      <div className="bg-card rounded-xl p-4 shadow-sm">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="بحث في المستودعات..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>
      </div>

      {/* Warehouses Table */}
      <div className="bg-card rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-muted">
              <tr>
                <th className="px-4 py-3 text-right text-sm font-semibold">الكود</th>
                <th className="px-4 py-3 text-right text-sm font-semibold">اسم المستودع</th>
                <th className="px-4 py-3 text-right text-sm font-semibold">العنوان</th>
                <th className="px-4 py-3 text-right text-sm font-semibold">الهاتف</th>
                <th className="px-4 py-3 text-right text-sm font-semibold">الحالة</th>
                <th className="px-4 py-3 text-right text-sm font-semibold">إجمالي المنتجات</th>
                <th className="px-4 py-3 text-right text-sm font-semibold">إجمالي القيمة</th>
                <th className="px-4 py-3 text-right text-sm font-semibold">إجراءات</th>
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
              ) : filteredWarehouses.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                    لا توجد مستودعات
                  </td>
                </tr>
              ) : (
                filteredWarehouses.map((wh) => (
                  <tr
                    key={wh.id}
                    className="border-t hover:bg-muted/50 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <span className="px-2 py-1 bg-muted rounded text-xs font-mono">
                        {wh.code}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Warehouse className="w-4 h-4 text-muted-foreground" />
                        <div>
                          <p className="font-medium text-sm">{wh.nameAr}</p>
                          <p className="text-xs text-muted-foreground">{wh.name}</p>
                        </div>
                        {wh.isDefault && (
                          <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {wh.address ? (
                        <div className="flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-muted-foreground" />
                          {wh.address}
                        </div>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {wh.phone ? (
                        <div className="flex items-center gap-1">
                          <Phone className="w-3 h-3 text-muted-foreground" />
                          {wh.phone}
                        </div>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-1 rounded-full text-xs ${
                          wh.isActive
                            ? "bg-green-100 text-green-700"
                            : "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {wh.isActive ? "نشط" : "غير نشط"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1 text-sm">
                        <Package className="w-4 h-4 text-muted-foreground" />
                        {wh.totalProducts}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm font-medium">
                      {formatCurrency(decimalToNumber(wh.totalValue))}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleEdit(wh)}
                          className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {wh.isActive && !wh.isDefault && (
                          <button
                            onClick={() => handleDelete(wh)}
                            className="p-2 text-muted-foreground hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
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

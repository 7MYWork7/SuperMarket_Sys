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
  Ruler,
} from "lucide-react";

interface Unit {
  id: string;
  name: string;
  nameAr: string;
  abbreviation?: string;
  abbreviationAr?: string;
  conversionRate: number;
  isDecimal: boolean;
  isActive: boolean;
  _count: { products: number };
}

export default function UnitsPage() {
  const { data: session } = useSession();
  const [units, setUnits] = useState<Unit[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [form, setForm] = useState({
    name: "",
    nameAr: "",
    abbreviation: "",
    abbreviationAr: "",
    conversionRate: "1",
    isDecimal: false,
    isActive: true,
  });

  const fetchUnits = async () => {
    setIsLoading(true);
    try {
      const params = searchTerm ? `?search=${searchTerm}` : "";
      const res = await fetch(`/api/units${params}`);
      const data = await res.json();
      setUnits(data.units || []);
    } catch {
      toast.error("فشل في جلب وحدات القياس");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (session) fetchUnits();
  }, [session, searchTerm]);

  const resetForm = () => {
    setForm({
      name: "",
      nameAr: "",
      abbreviation: "",
      abbreviationAr: "",
      conversionRate: "1",
      isDecimal: false,
      isActive: true,
    });
    setEditingId(null);
    setShowForm(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nameAr) {
      toast.error("يرجى ملء الحقول المطلوبة");
      return;
    }

    setIsSubmitting(true);
    try {
      const url = editingId ? `/api/units/${editingId}` : "/api/units";
      const method = editingId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          conversionRate: Number(form.conversionRate),
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error);
      }

      toast.success(editingId ? "تم تحديث وحدة القياس" : "تم إنشاء وحدة القياس بنجاح");
      resetForm();
      fetchUnits();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في الحفظ");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = (unit: Unit) => {
    setForm({
      name: unit.name || "",
      nameAr: unit.nameAr,
      abbreviation: unit.abbreviation || "",
      abbreviationAr: unit.abbreviationAr || "",
      conversionRate: unit.conversionRate.toString(),
      isDecimal: unit.isDecimal,
      isActive: unit.isActive,
    });
    setEditingId(unit.id);
    setShowForm(true);
  };

  const handleDelete = async (unit: Unit) => {
    if (!confirm(`هل أنت متأكد من حذف "${unit.nameAr}"؟`)) return;
    try {
      const res = await fetch(`/api/units/${unit.id}`, { method: "DELETE" });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error);
      }
      toast.success("تم حذف وحدة القياس");
      fetchUnits();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في الحذف");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">وحدات القياس</h1>
          <p className="text-muted-foreground">إدارة وحدات القياس ومعاملات التحويل</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchUnits}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            تحديث
          </button>
          <button
            onClick={() => { resetForm(); setShowForm(!showForm); }}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
          >
            <Plus className="w-4 h-4" />
            وحدة جديدة
          </button>
        </div>
      </div>

      {showForm && (
        <div className="bg-card rounded-xl p-6 shadow-sm border">
          <h2 className="text-lg font-semibold mb-4">
            {editingId ? "تعديل وحدة القياس" : "إضافة وحدة قياس جديدة"}
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                <label className="block text-sm font-medium mb-1">الاختصار بالعربي</label>
                <input
                  type="text"
                  value={form.abbreviationAr}
                  onChange={(e) => setForm({ ...form, abbreviationAr: e.target.value })}
                  placeholder="مثال: كجم"
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">الاختصار بالإنجليزي</label>
                <input
                  type="text"
                  value={form.abbreviation}
                  onChange={(e) => setForm({ ...form, abbreviation: e.target.value })}
                  placeholder="مثال: kg"
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">معامل التحويل</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={form.conversionRate}
                  onChange={(e) => setForm({ ...form, conversionRate: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  عدد الوحدات الأصغر المكافئة (مثال: 1 كرتون = 12 قطعة)
                </p>
              </div>
              <div className="flex items-center gap-2 pt-6">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  className="w-4 h-4"
                />
                <label className="text-sm font-medium">نشط</label>
              </div>
              <div className="flex items-center gap-2 pt-6">
                <input
                  type="checkbox"
                  checked={form.isDecimal}
                  onChange={(e) => setForm({ ...form, isDecimal: e.target.checked })}
                  className="w-4 h-4"
                />
                <label className="text-sm font-medium">بيع عشري (مثل الكيلوجرام)</label>
                <p className="text-xs text-muted-foreground">السماح بكميات كسرية</p>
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

      <div className="bg-card rounded-xl p-4 shadow-sm">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="بحث في وحدات القياس..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>
      </div>

      <div className="bg-card rounded-xl shadow-sm overflow-hidden">
        <table className="w-full">
          <thead className="bg-muted">
            <tr>
              <th className="px-4 py-3 text-right text-sm font-semibold">الوحدة</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">الاختصار</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">الاسم الإنجليزي</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">معامل التحويل</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">النوع</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">عدد المنتجات</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">الحالة</th>
              <th className="px-4 py-3 text-right text-sm font-semibold">الإجراءات</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto" />
                </td>
              </tr>
            ) : units.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                  لا توجد وحدات قياس
                </td>
              </tr>
            ) : (
              units.map((unit) => (
                <tr key={unit.id} className="border-t hover:bg-muted/50 transition-colors">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Ruler className="w-4 h-4 text-muted-foreground" />
                      <span className="font-medium">{unit.nameAr}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">
                    {unit.abbreviationAr || unit.abbreviation || "-"}
                  </td>
                  <td className="px-4 py-3 text-sm">{unit.name}</td>
                  <td className="px-4 py-3 text-sm">{unit.conversionRate}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-1 rounded-full text-xs ${
                        unit.isDecimal
                          ? "bg-blue-100 text-blue-700"
                          : "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {unit.isDecimal ? "عشري" : " صحيح"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm">{unit._count.products} منتج</td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-1 rounded-full text-xs ${
                        unit.isActive
                          ? "bg-green-100 text-green-700"
                          : "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {unit.isActive ? "نشط" : "غير نشط"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleEdit(unit)}
                        className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(unit)}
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
  );
}

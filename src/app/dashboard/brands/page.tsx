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
  Tag,
} from "lucide-react";

interface Brand {
  id: string;
  name: string;
  nameAr: string;
  description?: string;
  isActive: boolean;
  _count: { products: number };
}

export default function BrandsPage() {
  const { data: session } = useSession();
  const [brands, setBrands] = useState<Brand[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [form, setForm] = useState({ name: "", nameAr: "", description: "", isActive: true });

  const fetchBrands = async () => {
    setIsLoading(true);
    try {
      const params = searchTerm ? `?search=${searchTerm}` : "";
      const res = await fetch(`/api/brands${params}`);
      const data = await res.json();
      setBrands(data.brands || []);
    } catch {
      toast.error("فشل في جلب العلامات التجارية");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (session) fetchBrands();
  }, [session, searchTerm]);

  const resetForm = () => {
    setForm({ name: "", nameAr: "", description: "", isActive: true });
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
      const url = editingId ? `/api/brands/${editingId}` : "/api/brands";
      const method = editingId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error);
      }

      toast.success(editingId ? "تم تحديث العلامة التجارية" : "تم إنشاء العلامة التجارية بنجاح");
      resetForm();
      fetchBrands();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في الحفظ");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = (brand: Brand) => {
    setForm({
      name: brand.name,
      nameAr: brand.nameAr,
      description: brand.description || "",
      isActive: brand.isActive,
    });
    setEditingId(brand.id);
    setShowForm(true);
  };

  const handleDelete = async (brand: Brand) => {
    if (!confirm(`هل أنت متأكد من حذف "${brand.nameAr}"؟`)) return;
    try {
      const res = await fetch(`/api/brands/${brand.id}`, { method: "DELETE" });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error);
      }
      toast.success("تم حذف العلامة التجارية");
      fetchBrands();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في الحذف");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">العلامات التجارية</h1>
          <p className="text-muted-foreground">إدارة العلامات التجارية للمنتجات</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchBrands}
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
            علامة جديدة
          </button>
        </div>
      </div>

      {showForm && (
        <div className="bg-card rounded-xl p-6 shadow-sm border">
          <h2 className="text-lg font-semibold mb-4">
            {editingId ? "تعديل العلامة التجارية" : "إضافة علامة تجارية جديدة"}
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
              <div className="md:col-span-2">
                <label className="block text-sm font-medium mb-1">الوصف</label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  rows={2}
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  className="w-4 h-4"
                />
                <label className="text-sm font-medium">نشط</label>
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
            placeholder="بحث في العلامات التجارية..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>
      </div>

      {/* Brands Grid */}
      {isLoading ? (
        <div className="text-center py-8">
          <RefreshCw className="w-5 h-5 animate-spin mx-auto" />
        </div>
      ) : brands.length === 0 ? (
        <div className="bg-card rounded-xl p-8 text-center text-muted-foreground">
          لا توجد علامات تجارية
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {brands.map((brand) => (
            <div key={brand.id} className="bg-card rounded-xl p-4 shadow-sm border hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-primary/10 rounded-lg">
                    <Tag className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h3 className="font-medium">{brand.nameAr}</h3>
                    <p className="text-sm text-muted-foreground">{brand.name}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleEdit(brand)}
                    className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(brand)}
                    className="p-2 text-muted-foreground hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <span className="text-sm text-muted-foreground">
                  {brand._count.products} منتج
                </span>
                <span
                  className={`px-2 py-1 rounded-full text-xs ${
                    brand.isActive
                      ? "bg-green-100 text-green-700"
                      : "bg-gray-100 text-gray-700"
                  }`}
                >
                  {brand.isActive ? "نشط" : "غير نشط"}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

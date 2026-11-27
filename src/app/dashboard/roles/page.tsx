"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  Plus,
  RefreshCw,
  Edit2,
  Trash2,
  Shield,
  Users,
  Check,
  X,
} from "lucide-react";

interface Permission {
  id: string;
  resource: string;
  action: string;
  description?: string;
}

interface Role {
  id: string;
  name: string;
  nameAr: string;
  description?: string;
  isSystem: boolean;
  permissions: { permission: Permission }[];
  _count: { users: number };
}

const RESOURCES = [
  "products", "categories", "brands", "units", "warehouses", "inventory", "sales",
  "purchases", "customers", "suppliers", "expenses", "incomes",
  "cash_registers", "reports", "users", "roles", "settings", "audit_logs",
];

const ACTIONS = ["create", "read", "update", "delete", "export"];

const ACTION_LABELS: Record<string, string> = {
  create: "إنشاء",
  read: "عرض",
  update: "تعديل",
  delete: "حذف",
  export: "تصدير",
};

export default function RolesPage() {
  const { data: session } = useSession();
  const [roles, setRoles] = useState<Role[]>([]);
  const [allPermissions, setAllPermissions] = useState<Permission[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [form, setForm] = useState({
    name: "",
    nameAr: "",
    description: "",
    selectedPermissions: new Set<string>(),
  });

  const fetchRoles = async () => {
    setIsLoading(true);
    try {
      const [rolesRes, permsRes] = await Promise.all([
        fetch("/api/roles"),
        fetch("/api/permissions"),
      ]);
      const data = await rolesRes.json();
      setRoles(data.roles || []);
      if (permsRes.ok) {
        const permData = await permsRes.json();
        setAllPermissions(permData.permissions || []);
      }
    } catch {
      toast.error("فشل في جلب الأدوار");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (session) fetchRoles();
  }, [session]);

  const resetForm = () => {
    setForm({ name: "", nameAr: "", description: "", selectedPermissions: new Set() });
    setEditingId(null);
    setShowForm(false);
  };

  const togglePermission = (resource: string, action: string) => {
    const key = `${resource}:${action}`;
    setForm((prev) => {
      const next = new Set(prev.selectedPermissions);
      next.has(key) ? next.delete(key) : next.add(key);
      return { ...prev, selectedPermissions: next };
    });
  };

  const getAvailableActions = (resource: string) => {
    if (allPermissions.length === 0) return ACTIONS;
    const found = ACTIONS.filter((a) =>
      allPermissions.some((p) => p.resource === resource && p.action === a)
    );
    return found.length > 0 ? found : ACTIONS;
  };

  const toggleResourceAll = (resource: string) => {
    const resourceActions = getAvailableActions(resource);
    setForm((prev) => {
      const next = new Set(prev.selectedPermissions);
      const allSelected = resourceActions.every((a) => next.has(`${resource}:${a}`));
      resourceActions.forEach((a) => {
        if (allSelected) {
          next.delete(`${resource}:${a}`);
        } else {
          next.add(`${resource}:${a}`);
        }
      });
      return { ...prev, selectedPermissions: next };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nameAr) {
      toast.error("يرجى ملء جميع الحقول المطلوبة");
      return;
    }

    setIsSubmitting(true);
    try {
      const permissionIds = Array.from(form.selectedPermissions).map((key) => {
        const [resource, action] = key.split(":");
        return allPermissions.find((p) => p.resource === resource && p.action === action)?.id;
      }).filter(Boolean) as string[];

      const url = editingId ? `/api/roles/${editingId}` : "/api/roles";
      const method = editingId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          nameAr: form.nameAr,
          description: form.description || undefined,
          permissionIds,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error);
      }

      toast.success(editingId ? "تم تحديث الدور" : "تم إنشاء الدور بنجاح");
      resetForm();
      fetchRoles();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في الحفظ");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = (role: Role) => {
    const selectedPermissions = new Set(
      role.permissions.map((rp) => `${rp.permission.resource}:${rp.permission.action}`)
    );
    setForm({
      name: role.name,
      nameAr: role.nameAr,
      description: role.description || "",
      selectedPermissions,
    });
    setEditingId(role.id);
    setShowForm(true);
  };

  const handleDelete = async (role: Role) => {
    if (!confirm(`هل أنت متأكد من حذف "${role.nameAr}"؟`)) return;
    try {
      const res = await fetch(`/api/roles/${role.id}`, { method: "DELETE" });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error);
      }
      toast.success("تم حذف الدور");
      fetchRoles();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في الحذف");
    }
  };

  const RESOURCE_LABELS: Record<string, string> = {
    products: "المنتجات", categories: "الفئات", brands: "العلامات",
    units: "الوحدات", warehouses: "المستودعات", inventory: "المخزون", sales: "المبيعات",
    purchases: "المشتريات", customers: "العملاء", suppliers: "الموردين",
    expenses: "المصروفات", incomes: "الإيرادات", cash_registers: "الصناديق",
    reports: "التقارير", users: "الموظفين", roles: "الأدوار",
    settings: "الإعدادات", audit_logs: "سجل التدقيق",
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">إدارة الأدوار والصلاحيات</h1>
          <p className="text-muted-foreground">إنشاء الأدوار وتحديد صلاحياتها</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchRoles}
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
            دور جديد
          </button>
        </div>
      </div>

      {showForm && (
        <div className="bg-card rounded-xl p-6 shadow-sm border">
          <h2 className="text-lg font-semibold mb-4">
            {editingId ? "تعديل الدور" : "إضافة دور جديد"}
          </h2>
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
                <label className="block text-sm font-medium mb-1">الوصف</label>
                <input
                  type="text"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>

            {/* Permissions Matrix */}
            <div>
              <h3 className="text-sm font-medium mb-3">الصلاحيات</h3>
              <div className="overflow-x-auto border rounded-lg">
                <table className="w-full text-sm">
                  <thead className="bg-muted">
                    <tr>
                      <th className="px-3 py-2 text-right">المورد</th>
                      {ACTIONS.map((a) => (
                        <th key={a} className="px-3 py-2 text-center">
                          {ACTION_LABELS[a] || a}
                        </th>
                      ))}
                      <th className="px-3 py-2 text-center">الكل</th>
                    </tr>
                  </thead>
                  <tbody>
                    {RESOURCES.map((resource) => {
                      const availableActions = getAvailableActions(resource);
                      const allSelected = availableActions.every((a) =>
                        form.selectedPermissions.has(`${resource}:${a}`)
                      );
                      return (
                        <tr key={resource} className="border-t">
                          <td className="px-3 py-2 font-medium">
                            {RESOURCE_LABELS[resource] || resource}
                          </td>
                          {ACTIONS.map((action) => {
                            const isAvailable =
                              allPermissions.length === 0 ||
                              allPermissions.some(
                                (p) =>
                                  p.resource === resource && p.action === action
                              );
                            return (
                              <td key={action} className="px-3 py-2 text-center">
                                {isAvailable ? (
                                  <input
                                    type="checkbox"
                                    checked={form.selectedPermissions.has(
                                      `${resource}:${action}`
                                    )}
                                    onChange={() =>
                                      togglePermission(resource, action)
                                    }
                                    className="w-4 h-4"
                                  />
                                ) : (
                                  <span className="text-muted-foreground text-xs">
                                    -
                                  </span>
                                )}
                              </td>
                            );
                          })}
                          <td className="px-3 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => toggleResourceAll(resource)}
                              className={`p-1 rounded ${allSelected ? "bg-primary/20" : ""}`}
                            >
                              {allSelected ? (
                                <Check className="w-4 h-4 text-primary" />
                              ) : (
                                <X className="w-4 h-4 text-muted-foreground" />
                              )}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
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

      {/* Roles List */}
      {isLoading ? (
        <div className="text-center py-8">
          <RefreshCw className="w-5 h-5 animate-spin mx-auto" />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {roles.map((role) => (
            <div key={role.id} className="bg-card rounded-xl p-4 shadow-sm border">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-primary/10 rounded-lg">
                    <Shield className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h3 className="font-medium">{role.nameAr}</h3>
                    <p className="text-sm text-muted-foreground">{role.name}</p>
                  </div>
                </div>
                {!role.isSystem && (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleEdit(role)}
                      className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(role)}
                      className="p-2 text-muted-foreground hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
              <div className="mt-3 space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground flex items-center gap-1">
                    <Users className="w-4 h-4" /> {role._count.users} مستخدم
                  </span>
                  <span className="text-muted-foreground">
                    {role.permissions.length} صلاحية
                  </span>
                </div>
                {role.description && (
                  <p className="text-xs text-muted-foreground">{role.description}</p>
                )}
                <div className="flex flex-wrap gap-1">
                  {[...new Set(role.permissions.map((rp) => rp.permission.resource))].slice(0, 5).map((r) => (
                    <span key={r} className="px-2 py-0.5 bg-muted rounded text-xs">
                      {RESOURCE_LABELS[r] || r}
                    </span>
                  ))}
                  {role.permissions.length > 5 && (
                    <span className="px-2 py-0.5 bg-muted rounded text-xs">
                      +{role.permissions.length - 5}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

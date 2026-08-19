"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  RefreshCw,
  Save,
  Store,
  Receipt,
  Bell,
  DollarSign,
  Ruler,
  Edit2,
  Trash2,
} from "lucide-react";

interface Settings {
  [key: string]: string;
}

const TABS = [
  { id: "store", label: "معلومات المتجر", icon: Store },
  { id: "tax", label: "الضرائب والعملة", icon: DollarSign },
  { id: "receipt", label: "الإيصال", icon: Receipt },
  { id: "notifications", label: "الإشعارات", icon: Bell },
  { id: "units", label: "وحدات القياس", icon: Ruler },
];

export default function SettingsPage() {
  const { data: session } = useSession();
  const [settings, setSettings] = useState<Settings>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState("store");

  // Units management state
  const [units, setUnits] = useState<any[]>([]);
  const [showUnitForm, setShowUnitForm] = useState(false);
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [isSubmittingUnit, setIsSubmittingUnit] = useState(false);
  const [unitForm, setUnitForm] = useState({
    name: "",
    nameAr: "",
    conversionRate: "1",
    isDecimal: false,
    isActive: true,
  });

  const fetchSettings = async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/settings");
      if (!res.ok) throw new Error("Failed to fetch settings");
      const data = await res.json();
      setSettings(data.settings || {});
    } catch (error) {
      toast.error("فشل في جلب الإعدادات");
      console.error("Error fetching settings:", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (session) fetchSettings();
  }, [session]);

  // Fetch units when units tab is active
  useEffect(() => {
    if (activeTab === "units" && session) {
      fetchUnits();
    }
  }, [activeTab, session]);

  const fetchUnits = async () => {
    try {
      const res = await fetch("/api/units");
      const data = await res.json();
      setUnits(data.units || []);
    } catch (error) {
      toast.error("فشل في جلب وحدات القياس");
    }
  };

  const resetUnitForm = () => {
    setUnitForm({ name: "", nameAr: "", conversionRate: "1", isDecimal: false, isActive: true });
    setEditingUnitId(null);
    setShowUnitForm(false);
  };

  const handleUnitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitForm.nameAr) {
      toast.error("يرجى ملء الحقول المطلوبة");
      return;
    }

    setIsSubmittingUnit(true);
    try {
      const url = editingUnitId ? `/api/units/${editingUnitId}` : "/api/units";
      const method = editingUnitId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...unitForm,
          conversionRate: Number(unitForm.conversionRate),
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error);
      }

      toast.success(editingUnitId ? "تم تحديث وحدة القياس" : "تم إنشاء وحدة القياس بنجاح");
      resetUnitForm();
      fetchUnits();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في الحفظ");
    } finally {
      setIsSubmittingUnit(false);
    }
  };

  const handleUnitDelete = async (unit: any) => {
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

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error);
      }

      toast.success("تم حفظ الإعدادات بنجاح");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في حفظ الإعدادات");
    } finally {
      setIsSaving(false);
    }
  };

  const updateSetting = (key: string, value: string) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <RefreshCw className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">الإعدادات</h1>
          <p className="text-muted-foreground">إعدادات المتجر والنظام</p>
        </div>
        <button
          onClick={handleSave}
          disabled={isSaving}
          className="flex items-center gap-2 px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {isSaving ? "جاري الحفظ..." : "حفظ الإعدادات"}
        </button>
      </div>

      {/* Tabs */}
      <div className="bg-card rounded-xl shadow-sm p-1 flex gap-1">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-4 py-3 rounded-lg text-sm font-medium transition-colors flex-1 justify-center ${
              activeTab === tab.id
                ? "bg-primary text-primary-foreground"
                : "hover:bg-muted text-muted-foreground"
            }`}
          >
            <tab.icon className="w-4 h-4" />
            <span className="hidden md:inline">{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Store Info Tab */}
      {activeTab === "store" && (
        <div className="bg-card rounded-xl p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-semibold">معلومات المتجر</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">
                اسم المتجر (إنجليزي)
              </label>
              <input
                type="text"
                value={settings.storeName || ""}
                onChange={(e) => updateSetting("storeName", e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="Super Market"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">
                اسم المتجر (عربي)
              </label>
              <input
                type="text"
                value={settings.storeNameAr || ""}
                onChange={(e) => updateSetting("storeNameAr", e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="سوبر ماركت"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium mb-1">
                العنوان
              </label>
              <input
                type="text"
                value={settings.storeAddress || ""}
                onChange={(e) => updateSetting("storeAddress", e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="العنوان..."
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">
                الهاتف
              </label>
              <input
                type="text"
                value={settings.storePhone || ""}
                onChange={(e) => updateSetting("storePhone", e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="01234567890"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">
                البريد الإلكتروني
              </label>
              <input
                type="email"
                value={settings.storeEmail || ""}
                onChange={(e) => updateSetting("storeEmail", e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="store@example.com"
              />
            </div>
          </div>
        </div>
      )}

      {/* Tax & Currency Tab */}
      {activeTab === "tax" && (
        <div className="bg-card rounded-xl p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-semibold">الضرائب والعملة</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">
                نسبة الضريبة (%)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={settings.taxRate || "14"}
                onChange={(e) => updateSetting("taxRate", e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">العملة</label>
              <select
                value={settings.currency || "EGP"}
                onChange={(e) => updateSetting("currency", e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="EGP">جنيه مصري (EGP)</option>
                <option value="SAR">ريال سعودي (SAR)</option>
                <option value="AED">درهم إماراتي (AED)</option>
                <option value="KWD">دينار كويتي (KWD)</option>
                <option value="USD">دولار أمريكي (USD)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">
                رمز العملة
              </label>
              <input
                type="text"
                value={settings.currencySymbol || "ج.م"}
                onChange={(e) => updateSetting("currencySymbol", e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">
                حد التنبيه للمخزون المنخفض
              </label>
              <input
                type="number"
                min="0"
                value={settings.lowStockThreshold || "10"}
                onChange={(e) =>
                  updateSetting("lowStockThreshold", e.target.value)
                }
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          </div>
        </div>
      )}

      {/* Receipt Tab */}
      {activeTab === "receipt" && (
        <div className="bg-card rounded-xl p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-semibold">إعدادات الإيصال</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">
                تذييل الإيصال
              </label>
              <textarea
                value={settings.receiptFooter || ""}
                onChange={(e) => updateSetting("receiptFooter", e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                rows={3}
                placeholder="شكراً لتسوقكم من متجرنا"
              />
              <p className="text-xs text-muted-foreground mt-1">
                هذا النص سيظهر في نهاية كل إيصال
              </p>
            </div>
            <div className="bg-muted rounded-lg p-4">
              <h3 className="text-sm font-medium mb-2">معاينة الإيصال</h3>
              <div className="bg-white text-black p-4 rounded font-mono text-sm space-y-1 max-w-sm mx-auto border">
                <p className="text-center font-bold text-lg">
                  {settings.storeNameAr || "سوبر ماركت"}
                </p>
                <p className="text-center text-xs">
                  {settings.storeAddress || ""}
                </p>
                <p className="text-center text-xs">
                  {settings.storePhone || ""}
                </p>
                <hr className="border-dashed my-2" />
                <p className="text-center text-xs">
                  {settings.receiptFooter || "شكراً لتسوقكم من متجرنا"}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Notifications Tab */}
      {activeTab === "notifications" && (
        <div className="bg-card rounded-xl p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-semibold">إعدادات الإشعارات</h2>
          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 border rounded-lg">
              <div>
                <p className="font-medium">تفعيل الإشعارات</p>
                <p className="text-sm text-muted-foreground">
                  استقبال إشعارات النظام
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.enableNotifications === "true"}
                  onChange={(e) =>
                    updateSetting(
                      "enableNotifications",
                      e.target.checked ? "true" : "false"
                    )
                  }
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:ring-2 peer-focus:ring-primary rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
              </label>
            </div>
            <div className="flex items-center justify-between p-4 border rounded-lg">
              <div>
                <p className="font-medium">تنبيهات المخزون المنخفض</p>
                <p className="text-sm text-muted-foreground">
                  إشعار عند وصول المنتجات للحد الأدنى
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.enableLowStockAlerts === "true"}
                  onChange={(e) =>
                    updateSetting(
                      "enableLowStockAlerts",
                      e.target.checked ? "true" : "false"
                    )
                  }
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:ring-2 peer-focus:ring-primary rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
              </label>
            </div>
            <div className="flex items-center justify-between p-4 border rounded-lg">
              <div>
                <p className="font-medium">تنبيهات انتهاء الصلاحية</p>
                <p className="text-sm text-muted-foreground">
                  إشعار قبل انتهاء صلاحية المنتجات
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.enableExpiryAlerts === "true"}
                  onChange={(e) =>
                    updateSetting(
                      "enableExpiryAlerts",
                      e.target.checked ? "true" : "false"
                    )
                  }
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:ring-2 peer-focus:ring-primary rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Units Tab */}
      {activeTab === "units" && (
        <div className="bg-card rounded-xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">إدارة وحدات القياس</h2>
            <button
              onClick={() => { resetUnitForm(); setShowUnitForm(!showUnitForm); }}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors text-sm"
            >
              {showUnitForm ? "إلغاء" : "إضافة وحدة"}
            </button>
          </div>

          {showUnitForm && (
            <form onSubmit={handleUnitSubmit} className="p-4 border rounded-lg space-y-3 bg-muted/30">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">الاسم العربي *</label>
                  <input
                    type="text"
                    value={unitForm.nameAr}
                    onChange={(e) => setUnitForm({ ...unitForm, nameAr: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">الاسم الإنجليزي</label>
                  <input
                    type="text"
                    value={unitForm.name}
                    onChange={(e) => setUnitForm({ ...unitForm, name: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">معامل التحويل</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={unitForm.conversionRate}
                    onChange={(e) => setUnitForm({ ...unitForm, conversionRate: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div className="flex items-center gap-4 pt-6">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={unitForm.isDecimal}
                      onChange={(e) => setUnitForm({ ...unitForm, isDecimal: e.target.checked })}
                      className="w-4 h-4"
                    />
                    <span className="text-sm">بيع عشري</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={unitForm.isActive}
                      onChange={(e) => setUnitForm({ ...unitForm, isActive: e.target.checked })}
                      className="w-4 h-4"
                    />
                    <span className="text-sm">نشط</span>
                  </label>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={isSubmittingUnit}
                  className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50 text-sm"
                >
                  {isSubmittingUnit ? "جاري الحفظ..." : editingUnitId ? "تحديث" : "إضافة"}
                </button>
                <button
                  type="button"
                  onClick={resetUnitForm}
                  className="px-4 py-2 border rounded-lg hover:bg-muted transition-colors text-sm"
                >
                  إلغاء
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted">
                <tr>
                  <th className="px-3 py-2 text-right font-semibold">الوحدة</th>
                  <th className="px-3 py-2 text-right font-semibold">النوع</th>
                  <th className="px-3 py-2 text-right font-semibold">الحالة</th>
                  <th className="px-3 py-2 text-right font-semibold">إجراءات</th>
                </tr>
              </thead>
              <tbody>
                {units.map((unit) => (
                  <tr key={unit.id} className="border-t hover:bg-muted/50">
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <Ruler className="w-4 h-4 text-muted-foreground" />
                        <span className="font-medium">{unit.nameAr}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`px-2 py-1 rounded-full text-xs ${unit.isDecimal ? "bg-blue-100 text-blue-700" : "bg-gray-100 text-gray-700"}`}>
                        {unit.isDecimal ? "عشري" : " صحيح"}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`px-2 py-1 rounded-full text-xs ${unit.isActive ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-700"}`}>
                        {unit.isActive ? "نشط" : "غير نشط"}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex gap-1">
                        <button
                          onClick={() => {
                            setUnitForm({
                              name: unit.name,
                              nameAr: unit.nameAr,
                              conversionRate: unit.conversionRate.toString(),
                              isDecimal: unit.isDecimal,
                              isActive: unit.isActive,
                            });
                            setEditingUnitId(unit.id);
                            setShowUnitForm(true);
                          }}
                          className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleUnitDelete(unit)}
                          className="p-1.5 text-muted-foreground hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Save Button Bottom */}
      <div className="flex justify-end">
        <button
          onClick={handleSave}
          disabled={isSaving}
          className="flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50 font-medium"
        >
          <Save className="w-4 h-4" />
          {isSaving ? "جاري الحفظ..." : "حفظ الإعدادات"}
        </button>
      </div>
    </div>
  );
}

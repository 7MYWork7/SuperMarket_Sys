"use client";

import { useState, useEffect, useCallback } from "react";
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
  Scale,
  Database,
  Download,
  ShieldCheck,
  Edit2,
  Trash2,
} from "lucide-react";
import {
  CURRENCY_SYMBOLS,
  configureCurrency,
  formatDateTime,
} from "@/lib/utils";
import { parseWeightedBarcode } from "@/lib/weighted-barcode";

interface Settings {
  [key: string]: string;
}

interface BackupMeta {
  databaseSizeBytes: number;
  pgDumpAvailable: boolean;
  counts: {
    users: number;
    products: number;
    sales: number;
    purchases: number;
    customers: number;
    suppliers: number;
  };
  recentBackups: Array<{
    id: string;
    resourceId: string;
    createdAt: string;
    newData?: { format?: string; encrypted?: boolean; sizeBytes?: number };
    user?: { fullName?: string; username?: string };
  }>;
}

const TABS = [
  { id: "store", label: "معلومات المتجر", icon: Store },
  { id: "tax", label: "الضرائب والعملة", icon: DollarSign },
  { id: "receipt", label: "الإيصال والطباعة", icon: Receipt },
  { id: "notifications", label: "الإشعارات", icon: Bell },
  { id: "scale_loyalty", label: "الميزان والولاء", icon: Scale },
  { id: "units", label: "وحدات القياس", icon: Ruler },
  { id: "backup", label: "النسخ الاحتياطي", icon: Database },
];

export default function SettingsPage() {
  const { data: session } = useSession();
  const [settings, setSettings] = useState<Settings>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState("store");

  // Weighted barcode tester state
  const [testWeightedBarcode, setTestWeightedBarcode] = useState("2012345012500");

  // Units management state
  const [units, setUnits] = useState<any[]>([]);
  const [showUnitForm, setShowUnitForm] = useState(false);
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [isSubmittingUnit, setIsSubmittingUnit] = useState(false);
  const [unitForm, setUnitForm] = useState({
    name: "",
    nameAr: "",
    abbreviation: "",
    abbreviationAr: "",
    conversionRate: "1",
    isDecimal: false,
    isActive: true,
  });

  // Backup state
  const [backupMeta, setBackupMeta] = useState<BackupMeta | null>(null);
  const [isLoadingBackup, setIsLoadingBackup] = useState(false);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [backupFormat, setBackupFormat] = useState<"json" | "sql">("json");
  const [backupPassphrase, setBackupPassphrase] = useState("");
  const [isCreatingBackup, setIsCreatingBackup] = useState(false);

  const isAdmin = session?.user?.role === "Admin";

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

  const fetchUnits = async () => {
    try {
      const res = await fetch("/api/units");
      const data = await res.json();
      setUnits(data.units || []);
    } catch {
      toast.error("فشل في جلب وحدات القياس");
    }
  };

  const fetchBackupMeta = useCallback(async () => {
    setIsLoadingBackup(true);
    setBackupError(null);
    try {
      const res = await fetch("/api/admin/backup");
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "غير مصرح بعرض النسخ الاحتياطي");
      }
      setBackupMeta(data);
    } catch (err) {
      setBackupError(
        err instanceof Error ? err.message : "فشل في جلب معلومات النسخ الاحتياطي"
      );
    } finally {
      setIsLoadingBackup(false);
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    if (activeTab === "units") {
      fetchUnits();
    } else if (activeTab === "backup") {
      fetchBackupMeta();
    }
  }, [activeTab, session, fetchBackupMeta]);

  const resetUnitForm = () => {
    setUnitForm({
      name: "",
      nameAr: "",
      abbreviation: "",
      abbreviationAr: "",
      conversionRate: "1",
      isDecimal: false,
      isActive: true,
    });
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

      toast.success(
        editingUnitId ? "تم تحديث وحدة القياس" : "تم إنشاء وحدة القياس بنجاح"
      );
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

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "فشل في حفظ الإعدادات");
      }

      if (data.settings) {
        setSettings(data.settings);
        configureCurrency(
          data.settings.currency,
          data.settings.currencySymbol
        );
        window.dispatchEvent(
          new CustomEvent("settings-updated", { detail: data.settings })
        );
      }

      toast.success("تم حفظ الإعدادات بنجاح");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في حفظ الإعدادات");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDownloadBackup = async () => {
    if (backupPassphrase.trim() && backupPassphrase.trim().length < 8) {
      toast.error("كلمة مرور التشفير يجب أن لا تقل عن 8 أحرف");
      return;
    }

    setIsCreatingBackup(true);
    try {
      const res = await fetch("/api/admin/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          format: backupFormat,
          passphrase: backupPassphrase.trim() || undefined,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "فشل في إنشاء النسخة الاحتياطية");
      }

      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename="([^"]+)"/);
      const fileName =
        match?.[1] || `supermarket-backup.${backupFormat}${backupPassphrase.trim() ? ".enc" : ""}`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast.success(`تم تنزيل النسخة الاحتياطية (${fileName})`);
      setBackupPassphrase("");
      fetchBackupMeta();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "فشل في إنشاء النسخة الاحتياطية"
      );
    } finally {
      setIsCreatingBackup(false);
    }
  };

  const updateSetting = (key: string, value: string) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const handleCurrencyChange = (nextCurrency: string) => {
    const autoSymbol = CURRENCY_SYMBOLS[nextCurrency] || nextCurrency;
    setSettings((prev) => ({
      ...prev,
      currency: nextCurrency,
      currencySymbol: autoSymbol,
    }));
  };

  const weightedPreview = parseWeightedBarcode(testWeightedBarcode, settings);
  const visibleTabs = TABS.filter((t) => t.id !== "backup" || isAdmin);
  const isSettingsFormTab = activeTab !== "units" && activeTab !== "backup";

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
        {isSettingsFormTab && (
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="flex items-center gap-2 px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {isSaving ? "جاري الحفظ..." : "حفظ الإعدادات"}
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="bg-card rounded-xl shadow-sm p-1 flex flex-wrap gap-1">
        {visibleTabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors flex-1 min-w-[110px] justify-center ${
              activeTab === tab.id
                ? "bg-primary text-primary-foreground"
                : "hover:bg-muted text-muted-foreground"
            }`}
          >
            <tab.icon className="w-4 h-4 shrink-0" />
            <span>{tab.label}</span>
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
            <div>
              <label className="block text-sm font-medium mb-1">
                الرقم الضريبي للمتجر (VAT / Tax Number)
              </label>
              <input
                type="text"
                value={settings.storeTaxNumber || ""}
                onChange={(e) => updateSetting("storeTaxNumber", e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="300000000000003"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">الهاتف</label>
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
            <div>
              <label className="block text-sm font-medium mb-1">العنوان</label>
              <input
                type="text"
                value={settings.storeAddress || ""}
                onChange={(e) => updateSetting("storeAddress", e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="العنوان..."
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
                onChange={(e) => handleCurrencyChange(e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="EGP">جنيه مصري (EGP)</option>
                <option value="SAR">ريال سعودي (SAR)</option>
                <option value="AED">درهم إماراتي (AED)</option>
                <option value="KWD">دينار كويتي (KWD)</option>
                <option value="QAR">ريال قطري (QAR)</option>
                <option value="OMR">ريال عماني (OMR)</option>
                <option value="BHD">دينار بحريني (BHD)</option>
                <option value="JOD">دينار أردني (JOD)</option>
                <option value="USD">دولار أمريكي (USD)</option>
                <option value="EUR">يورو (EUR)</option>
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

      {/* Receipt & Printing Tab */}
      {activeTab === "receipt" && (
        <div className="bg-card rounded-xl p-6 shadow-sm space-y-6">
          <h2 className="text-lg font-semibold">
            إعدادات الإيصال والطباعة الحرارية
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">
                مقاس ورق الطباعة الحرارية
              </label>
              <select
                value={settings.receiptPaperWidth || "80"}
                onChange={(e) =>
                  updateSetting("receiptPaperWidth", e.target.value)
                }
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="80">80 مم (قياسي)</option>
                <option value="58">58 مم (مصغر)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">
                النص الترحيبي أعلى الإيصال
              </label>
              <input
                type="text"
                value={settings.receiptShowLogoText || ""}
                onChange={(e) =>
                  updateSetting("receiptShowLogoText", e.target.value)
                }
                placeholder="أهلاً بكم"
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium mb-1">
                تذييل الإيصال
              </label>
              <textarea
                value={settings.receiptFooter || ""}
                onChange={(e) => updateSetting("receiptFooter", e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                rows={2}
                placeholder="شكراً لتسوقكم من متجرنا"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[
              {
                key: "enableQrInvoice",
                title: "تفعيل رمز QR الضريبي (ZATCA)",
                desc: "تضمين رمز الاستجابة السريعة الضريبي في الفواتير والإيصالات",
              },
              {
                key: "receiptShowBarcode",
                title: "إظهار باركود رقم الفاتورة",
                desc: "طباعة باركود أسفل الإيصال لسهولة المسح عند المرتجع",
              },
              {
                key: "receiptAutoPrint",
                title: "الطباعة التلقائية عند الدفع",
                desc: "تشغيل نافذة الطباعة تلقائياً فور حفظ فاتورة الكاشير",
              },
              {
                key: "cashDrawerCommand",
                title: "تهيئة فتح درج النقدية",
                desc: "تمكين إشارة فتح الدرج في إعدادات الطابعة الحرارية",
              },
            ].map((toggle) => (
              <div
                key={toggle.key}
                className="flex items-center justify-between p-4 border rounded-lg"
              >
                <div>
                  <p className="font-medium text-sm">{toggle.title}</p>
                  <p className="text-xs text-muted-foreground">{toggle.desc}</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings[toggle.key] === "true"}
                    onChange={(e) =>
                      updateSetting(
                        toggle.key,
                        e.target.checked ? "true" : "false"
                      )
                    }
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:ring-2 peer-focus:ring-primary rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                </label>
              </div>
            ))}
          </div>

          <div className="bg-muted rounded-lg p-4">
            <h3 className="text-sm font-medium mb-2">
              معاينة الإيصال ({settings.receiptPaperWidth || "80"} مم)
            </h3>
            <div
              className={`bg-white text-black p-4 rounded font-mono text-xs space-y-1 mx-auto border ${
                settings.receiptPaperWidth === "58" ? "max-w-[240px]" : "max-w-xs"
              }`}
            >
              {settings.receiptShowLogoText && (
                <p className="text-center text-[11px] font-semibold">
                  {settings.receiptShowLogoText}
                </p>
              )}
              <p className="text-center font-bold text-base">
                {settings.storeNameAr || "سوبر ماركت"}
              </p>
              {settings.storeAddress && (
                <p className="text-center text-[11px]">
                  {settings.storeAddress}
                </p>
              )}
              {settings.storePhone && (
                <p className="text-center text-[11px]">
                  هاتف: {settings.storePhone}
                </p>
              )}
              {settings.storeTaxNumber && (
                <p className="text-center text-[11px]">
                  ض.ر: {settings.storeTaxNumber}
                </p>
              )}
              <hr className="border-dashed my-2" />
              <div className="flex justify-between">
                <span>حليب طازج × 1</span>
                <span>20.00 {settings.currencySymbol || "ج.م"}</span>
              </div>
              <hr className="border-dashed my-2" />
              {settings.enableQrInvoice === "true" && (
                <p className="text-center text-[10px] text-gray-500">
                  [رمز QR الضريبي]
                </p>
              )}
              {settings.receiptShowBarcode === "true" && (
                <p className="text-center text-[10px] text-gray-500">
                  |||| || |||| INV-0001
                </p>
              )}
              <p className="text-center text-[11px]">
                {settings.receiptFooter || "شكراً لتسوقكم من متجرنا"}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Notifications Tab */}
      {activeTab === "notifications" && (
        <div className="bg-card rounded-xl p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-semibold">إعدادات الإشعارات والتنبيهات</h2>
          <div className="space-y-3">
            {[
              {
                key: "enableNotifications",
                title: "تفعيل الإشعارات",
                desc: "استقبال إشعارات النظام الآلية",
              },
              {
                key: "enableLowStockAlerts",
                title: "تنبيهات المخزون المنخفض",
                desc: "إشعار عند وصول المنتجات للحد الأدنى",
              },
              {
                key: "enableExpiryAlerts",
                title: "تنبيهات انتهاء الصلاحية",
                desc: "إشعار قبل انتهاء صلاحية المنتجات",
              },
              {
                key: "enableCreditLimitAlerts",
                title: "تنبيهات الحد الائتماني للعملاء",
                desc: "إشعار عند اقتراب رصيد العميل من 80% أو تجاوز الحد الائتماني",
              },
              {
                key: "enableCashDiscrepancyAlerts",
                title: "تنبيهات فروقات إغلاق الصندوق",
                desc: "إشعار عند وجود عجز أو زيادة أثناء إغلاق الوردية",
              },
            ].map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between p-4 border rounded-lg"
              >
                <div>
                  <p className="font-medium">{item.title}</p>
                  <p className="text-sm text-muted-foreground">{item.desc}</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings[item.key] === "true"}
                    onChange={(e) =>
                      updateSetting(
                        item.key,
                        e.target.checked ? "true" : "false"
                      )
                    }
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:ring-2 peer-focus:ring-primary rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                </label>
              </div>
            ))}

            <div className="p-4 border rounded-lg">
              <label className="block text-sm font-medium mb-1">
                عدد الأيام للتنبيه قبل انتهاء الصلاحية
              </label>
              <input
                type="number"
                min="1"
                max="365"
                value={settings.expiryAlertDays || "30"}
                onChange={(e) => updateSetting("expiryAlertDays", e.target.value)}
                className="w-40 px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          </div>
        </div>
      )}

      {/* Weighted Scale & Loyalty Tab */}
      {activeTab === "scale_loyalty" && (
        <div className="space-y-6">
          {/* Weighted Barcode Settings */}
          <div className="bg-card rounded-xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">
                  إعدادات الميزان الإلكتروني (Weighted Barcodes)
                </h2>
                <p className="text-sm text-muted-foreground">
                  قراءة باركود الميزان واستخراج كود الصنف والوزن أو السعر تلقائياً في نقطة البيع
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.enableWeightedBarcodes === "true"}
                  onChange={(e) =>
                    updateSetting(
                      "enableWeightedBarcodes",
                      e.target.checked ? "true" : "false"
                    )
                  }
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:ring-2 peer-focus:ring-primary rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">
                  بادئات باركود الميزان
                </label>
                <input
                  type="text"
                  value={settings.weightedBarcodePrefixes || "20,21,22,27,28,29"}
                  onChange={(e) =>
                    updateSetting("weightedBarcodePrefixes", e.target.value)
                  }
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                  placeholder="20,21,22,27,28,29"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">
                  طول كود الصنف (خانات)
                </label>
                <input
                  type="number"
                  min="3"
                  max="8"
                  value={settings.weightedBarcodeCodeLength || "5"}
                  onChange={(e) =>
                    updateSetting("weightedBarcodeCodeLength", e.target.value)
                  }
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">
                  نوع القيمة المضمنة
                </label>
                <select
                  value={settings.weightedBarcodeMode || "WEIGHT"}
                  onChange={(e) =>
                    updateSetting("weightedBarcodeMode", e.target.value)
                  }
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                >
                  <option value="WEIGHT">الوزن (كجم)</option>
                  <option value="PRICE">السعر الإجمالي</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">
                  معامل القسمة
                </label>
                <input
                  type="number"
                  min="1"
                  value={settings.weightedBarcodeDivisor || "1000"}
                  onChange={(e) =>
                    updateSetting("weightedBarcodeDivisor", e.target.value)
                  }
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                />
              </div>
            </div>

            {/* Live Weighted Barcode Tester */}
            <div className="p-4 bg-muted/40 border rounded-lg space-y-2">
              <label className="block text-sm font-medium">
                أداة اختبار فورية لباركود الميزان
              </label>
              <div className="flex flex-col md:flex-row gap-3 items-start md:items-center">
                <input
                  type="text"
                  value={testWeightedBarcode}
                  onChange={(e) => setTestWeightedBarcode(e.target.value)}
                  className="px-3 py-2 border rounded-lg text-sm font-mono w-full md:w-64"
                  placeholder="مثال: 2012345012500"
                />
                {weightedPreview ? (
                  <div className="text-sm text-green-700 bg-green-50 border border-green-200 px-3 py-2 rounded-lg">
                    بادئة: <strong>{weightedPreview.prefix}</strong> | كود الصنف:{" "}
                    <strong className="font-mono">
                      {weightedPreview.itemCode}
                    </strong>{" "}
                    |{" "}
                    {weightedPreview.mode === "WEIGHT"
                      ? `الوزن: ${weightedPreview.weightKg} كجم`
                      : `السعر: ${weightedPreview.totalPrice}`}
                  </div>
                ) : (
                  <div className="text-sm text-muted-foreground">
                    لم يتم التعرف على الباركود كباركود ميزان وفق الإعدادات الحالية
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Loyalty Program Settings */}
          <div className="bg-card rounded-xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">برنامج نقاط الولاء</h2>
                <p className="text-sm text-muted-foreground">
                  اكسب عملاءك نقاطاً تلقائية مع كل فاتورة واستبدلها بخصومات في نقطة البيع
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.enableLoyalty === "true"}
                  onChange={(e) =>
                    updateSetting(
                      "enableLoyalty",
                      e.target.checked ? "true" : "false"
                    )
                  }
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:ring-2 peer-focus:ring-primary rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">
                  مبلغ الشراء لكل نقطة ({settings.currencySymbol || "ج.م"})
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={settings.loyaltySpendPerPoint || "10"}
                  onChange={(e) =>
                    updateSetting("loyaltySpendPerPoint", e.target.value)
                  }
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">
                  قيمة النقطة الواحدة ({settings.currencySymbol || "ج.م"})
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={settings.loyaltyPointValue || "0.25"}
                  onChange={(e) =>
                    updateSetting("loyaltyPointValue", e.target.value)
                  }
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">
                  الحد الأدنى للاستبدال (نقطة)
                </label>
                <input
                  type="number"
                  min="1"
                  value={settings.loyaltyMinRedeemPoints || "20"}
                  onChange={(e) =>
                    updateSetting("loyaltyMinRedeemPoints", e.target.value)
                  }
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">
                  أقصى نسبة خصم من الفاتورة (%)
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={settings.loyaltyMaxRedeemPercent || "50"}
                  onChange={(e) =>
                    updateSetting("loyaltyMaxRedeemPercent", e.target.value)
                  }
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                />
              </div>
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
              onClick={() => {
                resetUnitForm();
                setShowUnitForm(!showUnitForm);
              }}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors text-sm"
            >
              {showUnitForm ? "إلغاء" : "إضافة وحدة"}
            </button>
          </div>

          {showUnitForm && (
            <form
              onSubmit={handleUnitSubmit}
              className="p-4 border rounded-lg space-y-3 bg-muted/30"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">
                    الاسم العربي *
                  </label>
                  <input
                    type="text"
                    value={unitForm.nameAr}
                    onChange={(e) =>
                      setUnitForm({ ...unitForm, nameAr: e.target.value })
                    }
                    className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">
                    الاسم الإنجليزي
                  </label>
                  <input
                    type="text"
                    value={unitForm.name}
                    onChange={(e) =>
                      setUnitForm({ ...unitForm, name: e.target.value })
                    }
                    className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">
                    الاختصار بالعربي
                  </label>
                  <input
                    type="text"
                    value={unitForm.abbreviationAr}
                    onChange={(e) =>
                      setUnitForm({
                        ...unitForm,
                        abbreviationAr: e.target.value,
                      })
                    }
                    placeholder="مثال: كجم"
                    className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">
                    الاختصار بالإنجليزي
                  </label>
                  <input
                    type="text"
                    value={unitForm.abbreviation}
                    onChange={(e) =>
                      setUnitForm({
                        ...unitForm,
                        abbreviation: e.target.value,
                      })
                    }
                    placeholder="مثال: kg"
                    className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">
                    معامل التحويل
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={unitForm.conversionRate}
                    onChange={(e) =>
                      setUnitForm({
                        ...unitForm,
                        conversionRate: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div className="flex items-center gap-4 pt-6">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={unitForm.isDecimal}
                      onChange={(e) =>
                        setUnitForm({
                          ...unitForm,
                          isDecimal: e.target.checked,
                        })
                      }
                      className="w-4 h-4"
                    />
                    <span className="text-sm">بيع عشري</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={unitForm.isActive}
                      onChange={(e) =>
                        setUnitForm({ ...unitForm, isActive: e.target.checked })
                      }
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
                  {isSubmittingUnit
                    ? "جاري الحفظ..."
                    : editingUnitId
                      ? "تحديث"
                      : "إضافة"}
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
                  <th className="px-3 py-2 text-right font-semibold">
                    الاختصار
                  </th>
                  <th className="px-3 py-2 text-right font-semibold">النوع</th>
                  <th className="px-3 py-2 text-right font-semibold">الحالة</th>
                  <th className="px-3 py-2 text-right font-semibold">
                    إجراءات
                  </th>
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
                    <td className="px-3 py-2 text-muted-foreground">
                      {unit.abbreviationAr || unit.abbreviation || "-"}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`px-2 py-1 rounded-full text-xs ${
                          unit.isDecimal
                            ? "bg-blue-100 text-blue-700"
                            : "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {unit.isDecimal ? "عشري" : "صحيح"}
                      </span>
                    </td>
                    <td className="px-3 py-2">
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
                    <td className="px-3 py-2">
                      <div className="flex gap-1">
                        <button
                          onClick={() => {
                            setUnitForm({
                              name: unit.name || "",
                              nameAr: unit.nameAr,
                              abbreviation: unit.abbreviation || "",
                              abbreviationAr: unit.abbreviationAr || "",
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

      {/* Backup Tab (Admin only) */}
      {activeTab === "backup" && (
        <div className="space-y-6">
          <div className="bg-card rounded-xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary/10 rounded-lg">
                  <ShieldCheck className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold">
                    النسخ الاحتياطي لقاعدة البيانات
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    تصدير نسخة كاملة من بيانات المتجر بصيغة SQL أو JSON مع خيار التشفير بـ AES-256-GCM
                  </p>
                </div>
              </div>
              <button
                onClick={fetchBackupMeta}
                className="p-2 border rounded-lg hover:bg-muted"
                title="تحديث"
              >
                <RefreshCw
                  className={`w-4 h-4 ${isLoadingBackup ? "animate-spin" : ""}`}
                />
              </button>
            </div>

            {backupError ? (
              <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                {backupError}
              </div>
            ) : (
              backupMeta && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="p-3 border rounded-lg">
                    <p className="text-xs text-muted-foreground">حجم قاعدة البيانات</p>
                    <p className="font-bold text-lg">
                      {(backupMeta.databaseSizeBytes / (1024 * 1024)).toFixed(2)} MB
                    </p>
                  </div>
                  <div className="p-3 border rounded-lg">
                    <p className="text-xs text-muted-foreground">المنتجات</p>
                    <p className="font-bold text-lg">{backupMeta.counts.products}</p>
                  </div>
                  <div className="p-3 border rounded-lg">
                    <p className="text-xs text-muted-foreground">فواتير البيع</p>
                    <p className="font-bold text-lg">{backupMeta.counts.sales}</p>
                  </div>
                  <div className="p-3 border rounded-lg">
                    <p className="text-xs text-muted-foreground">أداة pg_dump</p>
                    <p
                      className={`font-bold text-sm mt-1 ${
                        backupMeta.pgDumpAvailable
                          ? "text-green-600"
                          : "text-amber-600"
                      }`}
                    >
                      {backupMeta.pgDumpAvailable ? "متوفرة" : "غير متوفرة (استخدم JSON)"}
                    </p>
                  </div>
                </div>
              )
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t">
              <div>
                <label className="block text-sm font-medium mb-1">
                  صيغة النسخة الاحتياطية
                </label>
                <select
                  value={backupFormat}
                  onChange={(e) =>
                    setBackupFormat(e.target.value as "json" | "sql")
                  }
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                >
                  <option value="json">JSON شامل (متوافق دائماً)</option>
                  <option
                    value="sql"
                    disabled={backupMeta ? !backupMeta.pgDumpAvailable : false}
                  >
                    PostgreSQL SQL Dump (pg_dump)
                  </option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">
                  كلمة مرور التشفير (اختياري، 8 أحرف على الأقل)
                </label>
                <input
                  type="password"
                  value={backupPassphrase}
                  onChange={(e) => setBackupPassphrase(e.target.value)}
                  placeholder="اتركه فارغاً للتصدير غير المشفر"
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                />
              </div>
              <div className="flex items-end">
                <button
                  onClick={handleDownloadBackup}
                  disabled={isCreatingBackup}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  {isCreatingBackup
                    ? "جاري التجهيز..."
                    : "إنشاء وتنزيل النسخة الاحتياطية"}
                </button>
              </div>
            </div>
          </div>

          {backupMeta && backupMeta.recentBackups.length > 0 && (
            <div className="bg-card rounded-xl shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b">
                <h3 className="font-semibold">سجل النسخ الاحتياطية الأخيرة</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted">
                    <tr>
                      <th className="px-4 py-2 text-right font-semibold">الملف</th>
                      <th className="px-4 py-2 text-right font-semibold">الصيغة</th>
                      <th className="px-4 py-2 text-right font-semibold">الحالة</th>
                      <th className="px-4 py-2 text-right font-semibold">الحجم</th>
                      <th className="px-4 py-2 text-right font-semibold">بواسطة</th>
                      <th className="px-4 py-2 text-right font-semibold">التاريخ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {backupMeta.recentBackups.map((b) => (
                      <tr key={b.id} className="border-t">
                        <td className="px-4 py-2 font-mono text-xs">
                          {b.resourceId}
                        </td>
                        <td className="px-4 py-2 uppercase">
                          {b.newData?.format || "-"}
                        </td>
                        <td className="px-4 py-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs ${
                              b.newData?.encrypted
                                ? "bg-green-100 text-green-700"
                                : "bg-gray-100 text-gray-700"
                            }`}
                          >
                            {b.newData?.encrypted ? "مشفرة" : "عادية"}
                          </span>
                        </td>
                        <td className="px-4 py-2">
                          {b.newData?.sizeBytes
                            ? `${(b.newData.sizeBytes / 1024).toFixed(1)} KB`
                            : "-"}
                        </td>
                        <td className="px-4 py-2">
                          {b.user?.fullName || b.user?.username || "-"}
                        </td>
                        <td className="px-4 py-2 text-muted-foreground">
                          {formatDateTime(b.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Save Button Bottom */}
      {isSettingsFormTab && (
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
      )}
    </div>
  );
}

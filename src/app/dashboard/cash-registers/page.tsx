"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { RefreshCw, Plus, Lock, Unlock, DollarSign, X } from "lucide-react";
import { formatCurrency, decimalToNumber, formatDateTime } from "@/lib/utils";

interface Warehouse {
  id: string;
  nameAr: string;
  code: string;
  isDefault?: boolean;
}

interface ShiftSummary {
  openingBalance: number;
  totalSales: number;
  cashSales: number;
  cardSales: number;
  bankSales: number;
  creditSales: number;
  totalReturns: number;
  cashReturns: number;
  cashExpenses: number;
  cashIncomes: number;
  expectedCash: number;
}

interface CashRegister {
  id: string;
  registerNumber: string;
  name: string;
  nameAr: string;
  warehouseId?: string | null;
  warehouse?: Warehouse | null;
  userId: string;
  openedAt: string;
  closedAt?: string;
  openingBalance: number;
  closingBalance?: number;
  expectedCash?: number;
  actualCash?: number;
  difference?: number;
  totalSales: number;
  totalReturns: number;
  status: string;
  notes?: string;
  user: { id: string; fullName: string };
}

const STATUS_MAP: Record<string, { label: string; color: string }> = {
  OPEN: { label: "مفتوح", color: "bg-green-100 text-green-700" },
  CLOSED: { label: "مغلق", color: "bg-gray-100 text-gray-700" },
};

export default function CashRegistersPage() {
  const { data: session } = useSession();
  const [registers, setRegisters] = useState<CashRegister[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showOpenForm, setShowOpenForm] = useState(false);
  const [showCloseForm, setShowCloseForm] = useState(false);
  const [closingRegisterId, setClosingRegisterId] = useState("");
  const [closingRegister, setClosingRegister] = useState<CashRegister | null>(null);
  const [closingSummary, setClosingSummary] = useState<ShiftSummary | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [openForm, setOpenForm] = useState({ warehouseId: "", openingBalance: "", name: "" });
  const [closeForm, setCloseForm] = useState({ closingBalance: "", actualCash: "", notes: "" });

  const fetchRegisters = async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/cash-registers");
      if (!res.ok) throw new Error("Failed to fetch registers");
      const data = await res.json();
      setRegisters(data.registers || data.cashRegisters || []);
    } catch {
      toast.error("فشل في جلب بيانات صناديق النقد");
    } finally {
      setIsLoading(false);
    }
  };

  const fetchWarehouses = async () => {
    try {
      const res = await fetch("/api/warehouses");
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      const list: Warehouse[] = data.warehouses || [];
      setWarehouses(list);
      const defaultWh = list.find((w) => w.isDefault) || list[0];
      if (defaultWh) {
        setOpenForm((prev) =>
          prev.warehouseId ? prev : { ...prev, warehouseId: defaultWh.id }
        );
      }
    } catch {
      console.error("Error fetching warehouses");
    }
  };

  useEffect(() => {
    if (session) { fetchRegisters(); fetchWarehouses(); }
  }, [session]);

  const handleOpen = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!openForm.openingBalance) {
      toast.error("يرجى إدخال الرصيد الافتتاحي");
      return;
    }
    setIsSubmitting(true);
    try {
      const defaultWhId =
        openForm.warehouseId ||
        warehouses.find((w) => w.isDefault)?.id ||
        warehouses[0]?.id ||
        undefined;
      const body = {
        warehouseId: defaultWhId,
        openingBalance: parseFloat(openForm.openingBalance),
        name: openForm.name || `صندوق ${new Date().toLocaleDateString("ar-EG")}`,
      };
      const res = await fetch("/api/cash-registers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) { const err = await res.json(); throw new Error(err.error); }
      toast.success("تم فتح الصندوق بنجاح");
      setShowOpenForm(false);
      setOpenForm({
        warehouseId: defaultWhId || "",
        openingBalance: "",
        name: "",
      });
      fetchRegisters();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في فتح الصندوق");
    } finally { setIsSubmitting(false); }
  };

  const handleStartClose = async (register: CashRegister) => {
    setClosingRegisterId(register.id);
    setClosingRegister(register);
    setClosingSummary(null);
    setCloseForm({ closingBalance: "", actualCash: "", notes: "" });
    setShowCloseForm(true);
    setLoadingSummary(true);
    try {
      const res = await fetch(`/api/cash-registers/${register.id}`);
      if (res.ok) {
        const data = await res.json();
        const summary: ShiftSummary | undefined = data.summary;
        if (summary) {
          setClosingSummary(summary);
          setCloseForm((prev) => ({
            ...prev,
            actualCash: String(summary.expectedCash),
            closingBalance: String(summary.expectedCash),
          }));
        }
      }
    } catch {
      toast.error("تعذر جلب ملخص الوردية");
    } finally {
      setLoadingSummary(false);
    }
  };

  const handleClose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (closeForm.actualCash === "") {
      toast.error("يرجى إدخال النقد الفعلي");
      return;
    }
    setIsSubmitting(true);
    try {
      const actualCash = parseFloat(closeForm.actualCash);
      const closingBalance =
        closeForm.closingBalance !== ""
          ? parseFloat(closeForm.closingBalance)
          : actualCash;
      const body = {
        closingBalance,
        actualCash,
        notes: closeForm.notes || undefined,
      };
      const res = await fetch(`/api/cash-registers/${closingRegisterId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) { const err = await res.json(); throw new Error(err.error); }
      toast.success("تم إغلاق الصندوق بنجاح");
      setShowCloseForm(false);
      setClosingRegisterId("");
      setClosingRegister(null);
      setClosingSummary(null);
      fetchRegisters();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في إغلاق الصندوق");
    } finally { setIsSubmitting(false); }
  };

  const openRegisters = registers.filter((r) => r.status === "OPEN");
  const closedRegisters = registers.filter((r) => r.status === "CLOSED");

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">صناديق النقد</h1>
          <p className="text-muted-foreground">إدارة صناديق النقد اليومية</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={fetchRegisters} className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted transition-colors">
            <RefreshCw className="w-4 h-4" /> تحديث
          </button>
          <button onClick={() => setShowOpenForm(true)} className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors">
            <Plus className="w-4 h-4" /> فتح صندوق
          </button>
        </div>
      </div>

      {showOpenForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-card rounded-xl p-6 shadow-sm border w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">فتح صندوق جديد</h2>
              <button onClick={() => setShowOpenForm(false)} className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleOpen} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">المستودع</label>
                <select value={openForm.warehouseId} onChange={(e) => setOpenForm({ ...openForm, warehouseId: e.target.value })} className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary">
                  <option value="">المستودع الافتراضي</option>
                  {warehouses.map((w) => (<option key={w.id} value={w.id}>{w.nameAr}</option>))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">اسم الصندوق</label>
                <input type="text" value={openForm.name} onChange={(e) => setOpenForm({ ...openForm, name: e.target.value })} className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">الرصيد الافتتاحي *</label>
                <input type="number" step="0.01" min="0" value={openForm.openingBalance} onChange={(e) => setOpenForm({ ...openForm, openingBalance: e.target.value })} className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary" required />
              </div>
              <div className="flex items-center gap-2">
                <button type="submit" disabled={isSubmitting} className="px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50">
                  {isSubmitting ? "جاري الفتح..." : "فتح الصندوق"}
                </button>
                <button type="button" onClick={() => setShowOpenForm(false)} className="px-6 py-2 border rounded-lg hover:bg-muted transition-colors">إلغاء</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showCloseForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-card rounded-xl p-6 shadow-sm border w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-semibold">إغلاق الصندوق</h2>
                {closingRegister && (
                  <p className="text-xs text-muted-foreground">
                    {closingRegister.nameAr || closingRegister.registerNumber}
                  </p>
                )}
              </div>
              <button onClick={() => setShowCloseForm(false)} className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            {loadingSummary ? (
              <div className="py-6 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin" />
                جاري حساب ملخص الوردية...
              </div>
            ) : closingSummary ? (
              <div className="bg-muted/50 border rounded-lg p-4 mb-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">الرصيد الافتتاحي:</span>
                  <span>{formatCurrency(closingSummary.openingBalance)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">المبيعات النقدية:</span>
                  <span className="text-green-600">+ {formatCurrency(closingSummary.cashSales)}</span>
                </div>
                {closingSummary.cardSales + closingSummary.bankSales + closingSummary.creditSales > 0 && (
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>مبيعات غير نقدية (بطاقة/بنك/آجل):</span>
                    <span>
                      {formatCurrency(
                        closingSummary.cardSales +
                          closingSummary.bankSales +
                          closingSummary.creditSales
                      )}
                    </span>
                  </div>
                )}
                {closingSummary.cashIncomes > 0 && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">إيرادات نقدية:</span>
                    <span className="text-green-600">+ {formatCurrency(closingSummary.cashIncomes)}</span>
                  </div>
                )}
                {closingSummary.cashReturns > 0 && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">مرتجعات نقدية:</span>
                    <span className="text-red-600">- {formatCurrency(closingSummary.cashReturns)}</span>
                  </div>
                )}
                {closingSummary.cashExpenses > 0 && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">مصروفات نقدية:</span>
                    <span className="text-red-600">- {formatCurrency(closingSummary.cashExpenses)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-base border-t pt-2">
                  <span>النقد المتوقع في الصندوق:</span>
                  <span className="text-primary">{formatCurrency(closingSummary.expectedCash)}</span>
                </div>
                {closeForm.actualCash !== "" && (
                  <div className="flex justify-between font-medium pt-1">
                    <span>الفرق (الفعلي - المتوقع):</span>
                    <span
                      className={
                        (parseFloat(closeForm.actualCash) || 0) - closingSummary.expectedCash < 0
                          ? "text-red-600"
                          : (parseFloat(closeForm.actualCash) || 0) - closingSummary.expectedCash > 0
                            ? "text-blue-600"
                            : "text-green-600"
                      }
                    >
                      {formatCurrency(
                        Math.round(
                          ((parseFloat(closeForm.actualCash) || 0) - closingSummary.expectedCash) *
                            100
                        ) / 100
                      )}
                    </span>
                  </div>
                )}
              </div>
            ) : null}

            <form onSubmit={handleClose} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">النقد الفعلي المعدود *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={closeForm.actualCash}
                  onChange={(e) =>
                    setCloseForm({
                      ...closeForm,
                      actualCash: e.target.value,
                      closingBalance: e.target.value,
                    })
                  }
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">ملاحظات الإغلاق</label>
                <textarea value={closeForm.notes} onChange={(e) => setCloseForm({ ...closeForm, notes: e.target.value })} className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary" rows={2} />
              </div>
              <div className="flex items-center gap-2">
                <button type="submit" disabled={isSubmitting} className="px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50">
                  {isSubmitting ? "جاري الإغلاق..." : "إغلاق الصندوق"}
                </button>
                <button type="button" onClick={() => setShowCloseForm(false)} className="px-6 py-2 border rounded-lg hover:bg-muted transition-colors">إلغاء</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div>
        <div className="flex items-center gap-2 mb-4">
          <Unlock className="w-5 h-5 text-green-600" />
          <h2 className="text-lg font-semibold">صناديق مفتوحة ({openRegisters.length})</h2>
        </div>
        {isLoading ? (
          <div className="text-center py-8"><RefreshCw className="w-5 h-5 animate-spin mx-auto text-muted-foreground" /></div>
        ) : openRegisters.length === 0 ? (
          <div className="bg-card rounded-xl p-8 text-center text-muted-foreground">لا توجد صناديق مفتوحة</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {openRegisters.map((reg) => (
              <div key={reg.id} className="bg-card rounded-xl p-6 shadow-sm border-2 border-green-200">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <div className="p-2 bg-green-100 rounded-lg"><Unlock className="w-5 h-5 text-green-600" /></div>
                    <div>
                      <h3 className="font-semibold">{reg.nameAr || reg.registerNumber}</h3>
                      <p className="text-xs text-muted-foreground">
                        {reg.registerNumber}
                        {reg.warehouse?.nameAr ? ` • ${reg.warehouse.nameAr}` : ""}
                      </p>
                    </div>
                  </div>
                  <span className="px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700">مفتوح</span>
                </div>
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between"><span className="text-muted-foreground">الرصيد الافتتاحي:</span><span className="font-medium">{formatCurrency(decimalToNumber(reg.openingBalance))}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">المبيعات:</span><span className="font-medium text-green-600">{formatCurrency(decimalToNumber(reg.totalSales))}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">المرتجعات:</span><span className="font-medium text-red-600">{formatCurrency(decimalToNumber(reg.totalReturns))}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">المستخدم:</span><span>{reg.user.fullName}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">تاريخ الفتح:</span><span>{formatDateTime(reg.openedAt)}</span></div>
                </div>
                <button onClick={() => handleStartClose(reg)} className="w-full mt-4 flex items-center justify-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors">
                  <Lock className="w-4 h-4" /> إغلاق الصندوق
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <div className="flex items-center gap-2 mb-4">
          <Lock className="w-5 h-5 text-gray-600" />
          <h2 className="text-lg font-semibold">صناديق مغلقة ({closedRegisters.length})</h2>
        </div>
        {closedRegisters.length === 0 ? (
          <div className="bg-card rounded-xl p-8 text-center text-muted-foreground">لا توجد صناديق مغلقة</div>
        ) : (
          <div className="bg-card rounded-xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-muted">
                  <tr>
                    <th className="px-4 py-3 text-right text-sm font-semibold">رقم الصندوق</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">الاسم</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">المستخدم</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">الافتتاحي</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">الإغلاقي</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">المبيعات</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">الفروق</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">التاريخ</th>
                  </tr>
                </thead>
                <tbody>
                  {closedRegisters.map((reg) => {
                    const diff = reg.difference ? decimalToNumber(reg.difference) : 0;
                    return (
                      <tr key={reg.id} className="border-t hover:bg-muted/50 transition-colors">
                        <td className="px-4 py-3 font-medium">{reg.registerNumber}</td>
                        <td className="px-4 py-3">{reg.nameAr || reg.name}</td>
                        <td className="px-4 py-3 text-sm text-muted-foreground">{reg.user.fullName}</td>
                        <td className="px-4 py-3 text-sm">{formatCurrency(decimalToNumber(reg.openingBalance))}</td>
                        <td className="px-4 py-3 text-sm">{reg.closingBalance != null ? formatCurrency(decimalToNumber(reg.closingBalance)) : "-"}</td>
                        <td className="px-4 py-3 text-sm text-green-600">{formatCurrency(decimalToNumber(reg.totalSales))}</td>
                        <td className={`px-4 py-3 text-sm font-medium ${diff !== 0 ? "text-red-600" : "text-green-600"}`}>
                          {formatCurrency(diff)}
                        </td>
                        <td className="px-4 py-3 text-sm text-muted-foreground">
                          {reg.closedAt ? formatDateTime(reg.closedAt) : "-"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

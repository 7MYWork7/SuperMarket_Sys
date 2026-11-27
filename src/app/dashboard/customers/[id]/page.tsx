"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  RefreshCw,
  ArrowRight,
  User,
  CreditCard,
  TrendingUp,
  TrendingDown,
  Plus,
  X,
  Award,
} from "lucide-react";
import { formatCurrency, decimalToNumber, formatDateTime } from "@/lib/utils";

interface Customer {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  email?: string;
  phone?: string;
  address?: string;
  taxNumber?: string;
  creditLimit: number;
  currentBalance: number;
  loyaltyPoints?: number;
  totalSpent?: number;
  isActive: boolean;
  notes?: string;
  createdAt: string;
}

interface LoyaltyTx {
  id: string;
  type: string;
  points: number;
  balanceAfter: number;
  monetaryValue: number;
  notes?: string;
  createdAt: string;
}

interface Transaction {
  id: string;
  type: string;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  referenceId?: string;
  notes?: string;
  createdAt: string;
}

const TYPE_MAP: Record<string, { label: string; color: string; icon: string }> = {
  sale: { label: "مبيعات", color: "text-red-600", icon: "sale" },
  payment: { label: "دفعة", color: "text-green-600", icon: "payment" },
  return: { label: "مرتجع", color: "text-blue-600", icon: "return" },
  adjustment: { label: "تعديل", color: "text-yellow-600", icon: "adjustment" },
};

export default function CustomerDetailPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const params = useParams();
  const customerId = params.id as string;

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loyaltyTransactions, setLoyaltyTransactions] = useState<LoyaltyTx[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);
  const [paymentForm, setPaymentForm] = useState({
    amount: "",
    paymentMethod: "CASH",
    reference: "",
    notes: "",
  });

  const fetchCustomer = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/customers/${customerId}`);
      if (!res.ok) throw new Error("Failed to fetch customer");
      const data = await res.json();
      setCustomer(data.customer || data);
      setTransactions(data.transactions || data.customer?.transactions || []);
      setLoyaltyTransactions(
        data.loyaltyTransactions || data.customer?.loyaltyTransactions || []
      );
    } catch (error) {
      toast.error("فشل في جلب بيانات العميل");
      console.error("Error fetching customer:", error);
    } finally {
      setIsLoading(false);
    }
  }, [customerId]);

  useEffect(() => {
    if (session && customerId) fetchCustomer();
  }, [session, customerId, fetchCustomer]);

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(paymentForm.amount);
    if (!amount || amount <= 0) {
      toast.error("يرجى إدخال مبلغ صحيح أكبر من صفر");
      return;
    }

    setIsSubmittingPayment(true);
    try {
      const res = await fetch(`/api/customers/${customerId}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount,
          paymentMethod: paymentForm.paymentMethod,
          reference: paymentForm.reference || undefined,
          notes: paymentForm.notes || undefined,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "فشل في تسجيل سند القبض");
      }
      const data = await res.json();
      toast.success(
        `تم تسجيل سند القبض بنجاح${data.receiptNumber ? ` (${data.receiptNumber})` : ""}`
      );
      setShowPaymentModal(false);
      setPaymentForm({ amount: "", paymentMethod: "CASH", reference: "", notes: "" });
      fetchCustomer();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في تسجيل السند");
    } finally {
      setIsSubmittingPayment(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <RefreshCw className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="space-y-6">
        <div className="bg-card rounded-xl p-8 text-center text-muted-foreground">
          لم يتم العثور على بيانات العميل
        </div>
        <div className="flex justify-center">
          <Link
            href="/dashboard/customers"
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
          >
            <ArrowRight className="w-4 h-4" />
            العودة لقائمة العملاء
          </Link>
        </div>
      </div>
    );
  }

  const balance = decimalToNumber(customer.currentBalance);
  const creditLimit = decimalToNumber(customer.creditLimit);
  const creditUsage = creditLimit > 0 ? (balance / creditLimit) * 100 : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link
            href="/dashboard/customers"
            className="p-2 border rounded-lg hover:bg-muted transition-colors"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              كشف حساب {customer.nameAr}
            </h1>
            <p className="text-muted-foreground">{customer.code}</p>
          </div>
        </div>
        <button
          onClick={() => setShowPaymentModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
        >
          <Plus className="w-4 h-4" />
          تسجيل سند قبض
        </button>
      </div>

      {showPaymentModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-card rounded-xl p-6 shadow-sm border w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">تسجيل سند قبض من العميل</h2>
              <button
                onClick={() => setShowPaymentModal(false)}
                className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handlePaymentSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">المبلغ المستلم *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={paymentForm.amount}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, amount: e.target.value })
                  }
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">طريقة الدفع</label>
                <select
                  value={paymentForm.paymentMethod}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, paymentMethod: e.target.value })
                  }
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="CASH">نقدي</option>
                  <option value="CARD">بطاقة</option>
                  <option value="BANK_TRANSFER">تحويل بنكي</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">المرجع</label>
                <input
                  type="text"
                  value={paymentForm.reference}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, reference: e.target.value })
                  }
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">ملاحظات</label>
                <textarea
                  value={paymentForm.notes}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, notes: e.target.value })
                  }
                  rows={2}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={isSubmittingPayment}
                  className="px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50"
                >
                  {isSubmittingPayment ? "جاري التسجيل..." : "حفظ السند"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  className="px-6 py-2 border rounded-lg hover:bg-muted"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Info Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-card rounded-xl p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-blue-100 rounded-lg">
              <User className="w-6 h-6 text-blue-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">الاسم</p>
              <p className="font-semibold">{customer.nameAr}</p>
              {customer.phone && (
                <p className="text-sm text-muted-foreground">{customer.phone}</p>
              )}
            </div>
          </div>
        </div>

        <div className="bg-card rounded-xl p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-amber-100 rounded-lg">
              <Award className="w-6 h-6 text-amber-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">نقاط الولاء</p>
              <p className="text-2xl font-bold text-amber-600">
                {customer.loyaltyPoints || 0}
              </p>
              <p className="text-xs text-muted-foreground">
                إجمالي المشتريات: {formatCurrency(decimalToNumber(customer.totalSpent))}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-card rounded-xl p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-red-100 rounded-lg">
              <TrendingDown className="w-6 h-6 text-red-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">الرصيد الحالي</p>
              <p className="text-2xl font-bold text-red-600">
                {formatCurrency(balance)}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-card rounded-xl p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-green-100 rounded-lg">
              <CreditCard className="w-6 h-6 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">حد الائتمان</p>
              <p className="text-2xl font-bold text-green-600">
                {formatCurrency(creditLimit)}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-card rounded-xl p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div
              className={`p-3 rounded-lg ${
                creditUsage >= 80 ? "bg-red-100" : "bg-green-100"
              }`}
            >
              <TrendingUp
                className={`w-6 h-6 ${
                  creditUsage >= 80 ? "text-red-600" : "text-green-600"
                }`}
              />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">نسبة الاستخدام</p>
              <p
                className={`text-2xl font-bold ${
                  creditUsage >= 80 ? "text-red-600" : "text-green-600"
                }`}
              >
                {creditUsage.toFixed(1)}%
              </p>
              {creditLimit > 0 && (
                <p className="text-xs text-muted-foreground">
                  {formatCurrency(balance)} / {formatCurrency(creditLimit)}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Customer Details */}
      <div className="bg-card rounded-xl p-6 shadow-sm">
        <h3 className="font-semibold mb-4">بيانات العميل</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
          <div>
            <span className="text-muted-foreground">الكود:</span>{" "}
            <span className="font-medium">{customer.code}</span>
          </div>
          <div>
            <span className="text-muted-foreground">الاسم بالإنجليزي:</span>{" "}
            <span className="font-medium">{customer.name}</span>
          </div>
          <div>
            <span className="text-muted-foreground">البريد الإلكتروني:</span>{" "}
            <span className="font-medium">{customer.email || "-"}</span>
          </div>
          <div>
            <span className="text-muted-foreground">العنوان:</span>{" "}
            <span className="font-medium">{customer.address || "-"}</span>
          </div>
          <div>
            <span className="text-muted-foreground">الرقم الضريبي:</span>{" "}
            <span className="font-medium">{customer.taxNumber || "-"}</span>
          </div>
          <div>
            <span className="text-muted-foreground">تاريخ الإنشاء:</span>{" "}
            <span className="font-medium">
              {formatDateTime(customer.createdAt)}
            </span>
          </div>
        </div>
      </div>

      {/* Transaction History */}
      <div className="bg-card rounded-xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b">
          <h3 className="font-semibold">سجل المعاملات</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-muted">
              <tr>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  التاريخ
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  النوع
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  المبلغ
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  الرصيد قبل
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  الرصيد بعد
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  ملاحظات
                </th>
              </tr>
            </thead>
            <tbody>
              {transactions.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-muted-foreground"
                  >
                    لا توجد معاملات
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => {
                  const typeInfo = TYPE_MAP[tx.type] || {
                    label: tx.type,
                    color: "text-gray-600",
                    icon: "other",
                  };
                  const isDebit = tx.type === "sale";
                  return (
                    <tr
                      key={tx.id}
                      className="border-t hover:bg-muted/50 transition-colors"
                    >
                      <td className="px-4 py-3 text-sm">
                        {formatDateTime(tx.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-1 rounded-full text-xs font-medium ${
                            isDebit
                              ? "bg-red-100 text-red-700"
                              : "bg-green-100 text-green-700"
                          }`}
                        >
                          {typeInfo.label}
                        </span>
                      </td>
                      <td
                        className={`px-4 py-3 font-medium ${typeInfo.color}`}
                      >
                        {isDebit ? "+" : "-"}
                        {formatCurrency(decimalToNumber(tx.amount))}
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {formatCurrency(decimalToNumber(tx.balanceBefore))}
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {formatCurrency(decimalToNumber(tx.balanceAfter))}
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {tx.notes || "-"}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Loyalty Transactions */}
      <div className="bg-card rounded-xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b flex items-center gap-2">
          <Award className="w-4 h-4 text-amber-600" />
          <h3 className="font-semibold">سجل نقاط الولاء</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-muted">
              <tr>
                <th className="px-4 py-3 text-right text-sm font-semibold">التاريخ</th>
                <th className="px-4 py-3 text-right text-sm font-semibold">العملية</th>
                <th className="px-4 py-3 text-right text-sm font-semibold">النقاط</th>
                <th className="px-4 py-3 text-right text-sm font-semibold">الرصيد بعد</th>
                <th className="px-4 py-3 text-right text-sm font-semibold">القيمة</th>
                <th className="px-4 py-3 text-right text-sm font-semibold">ملاحظات</th>
              </tr>
            </thead>
            <tbody>
              {loyaltyTransactions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    لا توجد حركات نقاط ولاء
                  </td>
                </tr>
              ) : (
                loyaltyTransactions.map((ltx) => {
                  const labels: Record<string, string> = {
                    EARN: "اكتساب",
                    REDEEM: "استبدال",
                    REVERSE: "عكس (مرتجع)",
                    ADJUST: "تسوية",
                  };
                  return (
                    <tr key={ltx.id} className="border-t hover:bg-muted/50">
                      <td className="px-4 py-3 text-sm">
                        {formatDateTime(ltx.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {labels[ltx.type] || ltx.type}
                      </td>
                      <td
                        className={`px-4 py-3 font-semibold ${
                          ltx.points >= 0 ? "text-green-600" : "text-red-600"
                        }`}
                      >
                        {ltx.points >= 0 ? `+${ltx.points}` : ltx.points}
                      </td>
                      <td className="px-4 py-3 text-sm">{ltx.balanceAfter}</td>
                      <td className="px-4 py-3 text-sm">
                        {formatCurrency(decimalToNumber(ltx.monetaryValue))}
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {ltx.notes || "-"}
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

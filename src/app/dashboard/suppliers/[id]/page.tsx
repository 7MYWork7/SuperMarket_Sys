"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  RefreshCw,
  ArrowRight,
  Building2,
  TrendingDown,
  Package,
  Plus,
  X,
} from "lucide-react";
import { formatCurrency, decimalToNumber, formatDateTime } from "@/lib/utils";

interface Supplier {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  email?: string;
  phone?: string;
  address?: string;
  taxNumber?: string;
  currentBalance: number;
  isActive: boolean;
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

const TYPE_MAP: Record<string, { label: string; bgColor: string }> = {
  purchase: { label: "مشتريات", bgColor: "bg-blue-100 text-blue-700" },
  payment: { label: "دفعة", bgColor: "bg-green-100 text-green-700" },
  return: { label: "مرتجع", bgColor: "bg-orange-100 text-orange-700" },
  adjustment: { label: "تعديل", bgColor: "bg-yellow-100 text-yellow-700" },
};

export default function SupplierDetailPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const params = useParams();
  const supplierId = params.id as string;

  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);
  const [paymentForm, setPaymentForm] = useState({
    amount: "",
    paymentMethod: "CASH",
    reference: "",
    notes: "",
  });

  const fetchSupplier = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/suppliers/${supplierId}`);
      if (!res.ok) throw new Error("Failed to fetch supplier");
      const data = await res.json();
      setSupplier(data.supplier || data);
      setTransactions(data.transactions || data.supplier?.transactions || []);
    } catch (error) {
      toast.error("فشل في جلب بيانات المورد");
      console.error("Error fetching supplier:", error);
    } finally {
      setIsLoading(false);
    }
  }, [supplierId]);

  useEffect(() => {
    if (session && supplierId) fetchSupplier();
  }, [session, supplierId, fetchSupplier]);

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(paymentForm.amount);
    if (!amount || amount <= 0) {
      toast.error("يرجى إدخال مبلغ صحيح أكبر من صفر");
      return;
    }

    setIsSubmittingPayment(true);
    try {
      const res = await fetch(`/api/suppliers/${supplierId}/payments`, {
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
        throw new Error(err.error || "فشل في تسجيل سند الصرف");
      }
      const data = await res.json();
      toast.success(
        `تم تسجيل سند الصرف بنجاح${data.voucherNumber ? ` (${data.voucherNumber})` : ""}`
      );
      setShowPaymentModal(false);
      setPaymentForm({ amount: "", paymentMethod: "CASH", reference: "", notes: "" });
      fetchSupplier();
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

  if (!supplier) {
    return (
      <div className="space-y-6">
        <div className="bg-card rounded-xl p-8 text-center text-muted-foreground">
          لم يتم العثور على بيانات المورد
        </div>
        <div className="flex justify-center">
          <Link
            href="/dashboard/suppliers"
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
          >
            <ArrowRight className="w-4 h-4" />
            العودة لقائمة الموردين
          </Link>
        </div>
      </div>
    );
  }

  const balance = decimalToNumber(supplier.currentBalance);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link
            href="/dashboard/suppliers"
            className="p-2 border rounded-lg hover:bg-muted transition-colors"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              كشف حساب {supplier.nameAr}
            </h1>
            <p className="text-muted-foreground">{supplier.code}</p>
          </div>
        </div>
        <button
          onClick={() => setShowPaymentModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
        >
          <Plus className="w-4 h-4" />
          تسجيل سند صرف
        </button>
      </div>

      {showPaymentModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-card rounded-xl p-6 shadow-sm border w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">تسجيل سند صرف للمورد</h2>
              <button
                onClick={() => setShowPaymentModal(false)}
                className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handlePaymentSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">المبلغ المدفوع *</label>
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
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-card rounded-xl p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-blue-100 rounded-lg">
              <Building2 className="w-6 h-6 text-blue-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">المورد</p>
              <p className="font-semibold">{supplier.nameAr}</p>
              {supplier.phone && (
                <p className="text-sm text-muted-foreground">{supplier.phone}</p>
              )}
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
              <Package className="w-6 h-6 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">
                إجمالي المعاملات
              </p>
              <p className="text-2xl font-bold">{transactions.length}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Supplier Details */}
      <div className="bg-card rounded-xl p-6 shadow-sm">
        <h3 className="font-semibold mb-4">بيانات المورد</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
          <div>
            <span className="text-muted-foreground">الكود:</span>{" "}
            <span className="font-medium">{supplier.code}</span>
          </div>
          <div>
            <span className="text-muted-foreground">الاسم بالإنجليزي:</span>{" "}
            <span className="font-medium">{supplier.name}</span>
          </div>
          <div>
            <span className="text-muted-foreground">البريد الإلكتروني:</span>{" "}
            <span className="font-medium">{supplier.email || "-"}</span>
          </div>
          <div>
            <span className="text-muted-foreground">العنوان:</span>{" "}
            <span className="font-medium">{supplier.address || "-"}</span>
          </div>
          <div>
            <span className="text-muted-foreground">الرقم الضريبي:</span>{" "}
            <span className="font-medium">{supplier.taxNumber || "-"}</span>
          </div>
          <div>
            <span className="text-muted-foreground">تاريخ الإنشاء:</span>{" "}
            <span className="font-medium">
              {formatDateTime(supplier.createdAt)}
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
                    bgColor: "bg-gray-100 text-gray-700",
                  };
                  const isDebit = tx.type === "purchase";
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
                          className={`px-2 py-1 rounded-full text-xs font-medium ${typeInfo.bgColor}`}
                        >
                          {typeInfo.label}
                        </span>
                      </td>
                      <td
                        className={`px-4 py-3 font-medium ${
                          isDebit ? "text-blue-600" : "text-green-600"
                        }`}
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
    </div>
  );
}

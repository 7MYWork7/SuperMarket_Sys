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
  const [isLoading, setIsLoading] = useState(true);

  const fetchCustomer = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/customers/${customerId}`);
      if (!res.ok) throw new Error("Failed to fetch customer");
      const data = await res.json();
      setCustomer(data.customer || data);
      setTransactions(data.transactions || data.customer?.transactions || []);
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
      </div>

      {/* Info Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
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
                <th className="px-4 py-3 text-left text-sm font-semibold">
                  التاريخ
                </th>
                <th className="px-4 py-3 text-left text-sm font-semibold">
                  النوع
                </th>
                <th className="px-4 py-3 text-left text-sm font-semibold">
                  المبلغ
                </th>
                <th className="px-4 py-3 text-left text-sm font-semibold">
                  الرصيد قبل
                </th>
                <th className="px-4 py-3 text-left text-sm font-semibold">
                  الرصيد بعد
                </th>
                <th className="px-4 py-3 text-left text-sm font-semibold">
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
    </div>
  );
}

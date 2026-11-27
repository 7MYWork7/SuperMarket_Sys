"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import Link from "next/link";
import {
  RefreshCw,
  DollarSign,
  TrendingUp,
  TrendingDown,
  Receipt,
  Wallet,
  ArrowLeft,
} from "lucide-react";
import { formatCurrency, decimalToNumber } from "@/lib/utils";
import { getLocalDateString } from "@/lib/date-utils";

interface FinanceSummary {
  totalExpenses: number;
  totalIncome: number;
  netBalance: number;
  expenseCount: number;
  incomeCount: number;
}

export default function FinancePage() {
  const { data: session } = useSession();
  const [summary, setSummary] = useState<FinanceSummary>({
    totalExpenses: 0,
    totalIncome: 0,
    netBalance: 0,
    expenseCount: 0,
    incomeCount: 0,
  });
  const [isLoading, setIsLoading] = useState(true);

  const fetchSummary = async () => {
    setIsLoading(true);
    try {
      const now = new Date();
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);

      const startDate = getLocalDateString(firstDay);
      const endDate = getLocalDateString(lastDay);

      const [expensesRes, incomesRes] = await Promise.all([
        fetch(`/api/expenses?limit=1000`),
        fetch(`/api/incomes?limit=1000`),
      ]);

      let totalExpenses = 0;
      let expenseCount = 0;
      let totalIncome = 0;
      let incomeCount = 0;

      if (expensesRes.ok) {
        const expensesData = await expensesRes.json();
        const expenses = expensesData.expenses || [];
        const currentMonthExpenses = expenses.filter((e: any) => {
          const d = new Date(e.expenseDate);
          return d >= firstDay && d <= lastDay;
        });
        totalExpenses = currentMonthExpenses.reduce(
          (sum: number, e: any) => sum + decimalToNumber(e.amount),
          0
        );
        expenseCount = currentMonthExpenses.length;
      }

      if (incomesRes.ok) {
        const incomesData = await incomesRes.json();
        const incomes = incomesData.incomes || [];
        const currentMonthIncomes = incomes.filter((i: any) => {
          const d = new Date(i.incomeDate);
          return d >= firstDay && d <= lastDay;
        });
        totalIncome = currentMonthIncomes.reduce(
          (sum: number, i: any) => sum + decimalToNumber(i.amount),
          0
        );
        incomeCount = currentMonthIncomes.length;
      }

      setSummary({
        totalExpenses,
        totalIncome,
        netBalance: totalIncome - totalExpenses,
        expenseCount,
        incomeCount,
      });
    } catch (error) {
      toast.error("فشل في جلب البيانات المالية");
      console.error("Error fetching finance summary:", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (session) fetchSummary();
  }, [session]);

  const navCards = [
    {
      title: "المصروفات",
      description: "إدارة وتسجيل المصروفات",
      href: "/dashboard/expenses",
      icon: TrendingDown,
      color: "bg-red-100 text-red-600",
    },
    {
      title: "الإيرادات",
      description: "إدارة وتسجيل الإيرادات",
      href: "/dashboard/incomes",
      icon: TrendingUp,
      color: "bg-green-100 text-green-600",
    },
    {
      title: "صناديق النقد",
      description: "إدارة صناديق النقد اليومية",
      href: "/dashboard/cash-registers",
      icon: Wallet,
      color: "bg-blue-100 text-blue-600",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">المالية</h1>
          <p className="text-muted-foreground">
            ملخص الحالة المالية للمتجر
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchSummary}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            تحديث
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="bg-card rounded-xl p-6 shadow-sm animate-pulse"
            >
              <div className="h-4 bg-muted rounded w-24 mb-2" />
              <div className="h-8 bg-muted rounded w-32" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-card rounded-xl p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">
                  إجمالي الإيرادات (هذا الشهر)
                </p>
                <p className="text-2xl font-bold text-green-600">
                  {formatCurrency(summary.totalIncome)}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {summary.incomeCount} عملية إيراد
                </p>
              </div>
              <div className="p-3 bg-green-100 rounded-lg">
                <TrendingUp className="w-6 h-6 text-green-600" />
              </div>
            </div>
          </div>
          <div className="bg-card rounded-xl p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">
                  إجمالي المصروفات (هذا الشهر)
                </p>
                <p className="text-2xl font-bold text-red-600">
                  {formatCurrency(summary.totalExpenses)}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {summary.expenseCount} عملية مصروف
                </p>
              </div>
              <div className="p-3 bg-red-100 rounded-lg">
                <TrendingDown className="w-6 h-6 text-red-600" />
              </div>
            </div>
          </div>
          <div className="bg-card rounded-xl p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">صافي الرصيد</p>
                <p
                  className={`text-2xl font-bold ${
                    summary.netBalance >= 0
                      ? "text-green-600"
                      : "text-red-600"
                  }`}
                >
                  {formatCurrency(summary.netBalance)}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  الإيرادات - المصروفات
                </p>
              </div>
              <div className="p-3 bg-purple-100 rounded-lg">
                <DollarSign className="w-6 h-6 text-purple-600" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Navigation Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {navCards.map((card) => (
          <Link key={card.href} href={card.href}>
            <div className="bg-card rounded-xl p-6 shadow-sm hover:shadow-md transition-shadow cursor-pointer group">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-lg font-semibold group-hover:text-primary transition-colors">
                    {card.title}
                  </h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    {card.description}
                  </p>
                </div>
                <div className={`p-3 rounded-lg ${card.color}`}>
                  <card.icon className="w-6 h-6" />
                </div>
              </div>
              <div className="flex items-center gap-1 text-primary mt-4 text-sm">
                <span>عرض</span>
                <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

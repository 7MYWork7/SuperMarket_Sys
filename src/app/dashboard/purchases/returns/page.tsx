"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Undo2,
} from "lucide-react";
import {
  formatCurrency,
  decimalToNumber,
  formatDateTime,
} from "@/lib/utils";

interface PurchaseReturn {
  id: string;
  returnNumber: string;
  returnDate: string;
  subtotal: number;
  taxAmount: number;
  total: number;
  refundMethod: string;
  notes: string | null;
  purchase: {
    id: string;
    purchaseNumber: string;
    supplier: {
      id: string;
      nameAr: string;
    };
  };
  items: {
    id: string;
    quantity: number;
    unitCost: number;
    total: number;
    product: {
      id: string;
      nameAr: string;
    };
  }[];
}

interface ReturnsResponse {
  returns: PurchaseReturn[];
  total: number;
  page: number;
  totalPages: number;
}

const PAYMENT_METHODS: Record<string, string> = {
  CASH: "نقدي",
  CARD: "بطاقة",
  BANK_TRANSFER: "تحويل بنكي",
  CREDIT: "آجل",
  MIXED: "مختلط",
};

export default function PurchaseReturnsPage() {
  const { data: session } = useSession();
  const [returns, setReturns] = useState<PurchaseReturn[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const itemsPerPage = 20;

  const fetchReturns = async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("page", String(currentPage));
      params.set("limit", String(itemsPerPage));
      if (searchTerm) params.set("search", searchTerm);
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);

      const res = await fetch(`/api/purchases/returns?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch purchase returns");
      const data: ReturnsResponse = await res.json();
      setReturns(data.returns || []);
      setTotalPages(data.totalPages || 1);
      setTotalItems(data.total || 0);
    } catch (error) {
      toast.error("فشل في جلب مرتجعات المشتريات");
      console.error("Error fetching purchase returns:", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (session) fetchReturns();
  }, [session, currentPage, startDate, endDate]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  const handleSearchKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") fetchReturns();
  };

  const totalReturnsAmount = returns.reduce(
    (sum, r) => sum + decimalToNumber(r.total),
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            مرتجعات المشتريات
          </h1>
          <p className="text-muted-foreground">
            عرض وإدارة مرتجعات المشتريات من الموردين
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchReturns}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            تحديث
          </button>
        </div>
      </div>

      {/* Summary */}
      <div className="bg-card rounded-xl p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">
              إجمالي المرتجعات ({totalItems})
            </p>
            <p className="text-2xl font-bold text-red-600">
              {formatCurrency(totalReturnsAmount)}
            </p>
          </div>
          <div className="p-3 bg-red-100 rounded-lg">
            <Undo2 className="w-6 h-6 text-red-600" />
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-card rounded-xl p-6 shadow-sm space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="بحث برقم المرجع أو الفاتورة..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              className="w-full pl-10 pr-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="relative">
            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="من تاريخ"
              className="w-full pl-10 pr-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="relative">
            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="إلى تاريخ"
              className="w-full pl-10 pr-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
        </div>

        <div className="flex items-center pt-2">
          <span className="text-sm text-muted-foreground">
            عرض {returns.length} من {totalItems} مرتجع
          </span>
        </div>
      </div>

      {/* Returns Table */}
      <div className="bg-card rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-muted">
              <tr>
                <th className="px-4 py-3 text-left text-sm font-semibold">
                  رقم المرجع
                </th>
                <th className="px-4 py-3 text-left text-sm font-semibold">
                  رقم الفاتورة
                </th>
                <th className="px-4 py-3 text-left text-sm font-semibold">
                  المورد
                </th>
                <th className="px-4 py-3 text-left text-sm font-semibold">
                  التاريخ
                </th>
                <th className="px-4 py-3 text-left text-sm font-semibold">
                  المجموع
                </th>
                <th className="px-4 py-3 text-left text-sm font-semibold">
                  طريقة الاسترداد
                </th>
                <th className="px-4 py-3 text-left text-sm font-semibold">
                  ملاحظات
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="w-5 h-5 animate-spin" />
                      جاري التحميل...
                    </div>
                  </td>
                </tr>
              ) : returns.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-muted-foreground"
                  >
                    لا توجد مرتجعات مشتريات لعرضها
                  </td>
                </tr>
              ) : (
                returns.map((ret) => (
                  <tr
                    key={ret.id}
                    className="border-t hover:bg-muted/50 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <span className="font-medium text-primary">
                        {ret.returnNumber}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-sm">
                        {ret.purchase.purchaseNumber}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-sm">
                        {ret.purchase.supplier.nameAr}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-sm text-muted-foreground">
                        {formatDateTime(ret.returnDate)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-red-600">
                        {formatCurrency(decimalToNumber(ret.total))}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-sm text-muted-foreground">
                        {PAYMENT_METHODS[ret.refundMethod] || ret.refundMethod}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-sm text-muted-foreground max-w-[200px] truncate block">
                        {ret.notes || "-"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="p-2 border rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-muted transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="px-4 py-2">
              صفحة {currentPage} من {totalPages}
            </span>
            <button
              onClick={() =>
                setCurrentPage((p) => Math.min(totalPages, p + 1))
              }
              disabled={currentPage >= totalPages}
              className="p-2 border rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-muted transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

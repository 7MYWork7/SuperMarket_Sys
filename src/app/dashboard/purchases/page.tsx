"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  Search,
  Plus,
  RefreshCw,
  Eye,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Package,
} from "lucide-react";
import { formatCurrency, decimalToNumber, formatDateTime } from "@/lib/utils";

interface Purchase {
  id: string;
  purchaseNumber: string;
  purchaseDate: string;
  supplier: {
    id: string;
    nameAr: string;
    name: string;
    code: string;
  };
  warehouse: {
    id: string;
    nameAr: string;
  };
  user: {
    id: string;
    fullName: string;
  };
  subtotal: number;
  discount: number;
  taxAmount: number;
  total: number;
  paymentMethod: string;
  amountPaid: number;
  amountDue: number;
  status: string;
}

interface PurchasesResponse {
  purchases: Purchase[];
  total: number;
  page: number;
  totalPages: number;
  summary: {
    totalAmount: number;
    totalPaid: number;
    totalDue: number;
  };
}

interface Supplier {
  id: string;
  nameAr: string;
  code: string;
}

const STATUS_OPTIONS = [
  { value: "", label: "جميع الحالات" },
  { value: "DRAFT", label: "مسودة" },
  { value: "ORDERED", label: "تم الطلب" },
  { value: "RECEIVED", label: "تم الاستلام" },
  { value: "COMPLETED", label: "مكتملة" },
  { value: "CANCELLED", label: "ملغاة" },
];

const STATUS_MAP: Record<string, { label: string; color: string }> = {
  COMPLETED: { label: "مكتملة", color: "bg-green-100 text-green-700" },
  DRAFT: { label: "مسودة", color: "bg-yellow-100 text-yellow-700" },
  ORDERED: { label: "تم الطلب", color: "bg-blue-100 text-blue-700" },
  RECEIVED: { label: "تم الاستلام", color: "bg-purple-100 text-purple-700" },
  CANCELLED: { label: "ملغاة", color: "bg-red-100 text-red-700" },
};

const PAYMENT_METHODS: Record<string, string> = {
  CASH: "نقدي",
  CARD: "بطاقة",
  BANK_TRANSFER: "تحويل بنكي",
  CREDIT: "آجل",
  MIXED: "مختلط",
};

export default function PurchasesPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [supplierFilter, setSupplierFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [summary, setSummary] = useState({
    totalAmount: 0,
    totalPaid: 0,
    totalDue: 0,
  });
  const itemsPerPage = 20;

  const fetchPurchases = async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("page", String(currentPage));
      params.set("limit", String(itemsPerPage));
      if (searchTerm) params.set("search", searchTerm);
      if (statusFilter) params.set("status", statusFilter);
      if (supplierFilter) params.set("supplierId", supplierFilter);
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);

      const res = await fetch(`/api/purchases?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch purchases");
      const data: PurchasesResponse = await res.json();
      setPurchases(data.purchases || []);
      setTotalPages(data.totalPages || 1);
      setTotalItems(data.total || 0);
      setSummary(
        data.summary || { totalAmount: 0, totalPaid: 0, totalDue: 0 }
      );
    } catch (error) {
      toast.error("فشل في جلب بيانات المشتريات");
      console.error("Error fetching purchases:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchSuppliers = async () => {
    try {
      const res = await fetch("/api/suppliers?limit=100");
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setSuppliers(data.suppliers || []);
    } catch {
      console.error("Error fetching suppliers");
    }
  };

  useEffect(() => {
    if (session) {
      fetchPurchases();
      fetchSuppliers();
    }
  }, [session, currentPage, statusFilter, supplierFilter, startDate, endDate]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  const handleSearchKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") fetchPurchases();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">المشتريات</h1>
          <p className="text-muted-foreground">
            عرض وإدارة جميع فواتير المشتريات
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchPurchases}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            تحديث
          </button>
          <button
            onClick={() => router.push("/dashboard/purchases/new")}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
          >
            <Plus className="w-4 h-4" />
            مشتريات جديدة
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-card rounded-xl p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">
                إجمالي المشتريات
              </p>
              <p className="text-2xl font-bold text-foreground">
                {formatCurrency(decimalToNumber(summary.totalAmount))}
              </p>
            </div>
            <div className="p-3 bg-blue-100 rounded-lg">
              <Package className="w-6 h-6 text-blue-600" />
            </div>
          </div>
        </div>
        <div className="bg-card rounded-xl p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">المدفوع</p>
              <p className="text-2xl font-bold text-green-600">
                {formatCurrency(decimalToNumber(summary.totalPaid))}
              </p>
            </div>
            <div className="p-3 bg-green-100 rounded-lg">
              <Package className="w-6 h-6 text-green-600" />
            </div>
          </div>
        </div>
        <div className="bg-card rounded-xl p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">المستحق</p>
              <p className="text-2xl font-bold text-red-600">
                {formatCurrency(decimalToNumber(summary.totalDue))}
              </p>
            </div>
            <div className="p-3 bg-red-100 rounded-lg">
              <Package className="w-6 h-6 text-red-600" />
            </div>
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
              placeholder="بحث برقم الفاتورة..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              className="w-full pl-10 pr-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <select
            value={supplierFilter}
            onChange={(e) => {
              setSupplierFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="">جميع الموردين</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nameAr}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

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
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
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

        <div className="flex items-center justify-between pt-2">
          <span className="text-sm text-muted-foreground">
            عرض {purchases.length} من {totalItems} فاتورة
          </span>
          <Link
            href="/dashboard/purchases/returns"
            className="text-sm text-primary hover:underline"
          >
            عرض المرتجعات
          </Link>
        </div>
      </div>

      {/* Purchases Table */}
      <div className="bg-card rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-muted">
              <tr>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  رقم الفاتورة
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  المورد
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  المستودع
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  التاريخ
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  الإجمالي
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  المدفوع
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  المتبقي
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  الحالة
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  الإجراءات
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="w-5 h-5 animate-spin" />
                      جاري التحميل...
                    </div>
                  </td>
                </tr>
              ) : purchases.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-8 text-center text-muted-foreground"
                  >
                    لا توجد فواتير مشتريات لعرضها
                  </td>
                </tr>
              ) : (
                purchases.map((purchase) => (
                  <tr
                    key={purchase.id}
                    className="border-t hover:bg-muted/50 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3">
                      <span className="font-medium text-primary">
                        {purchase.purchaseNumber}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-sm">
                        {purchase.supplier.nameAr}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-sm text-muted-foreground">
                        {purchase.warehouse.nameAr}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-sm text-muted-foreground">
                        {formatDateTime(purchase.purchaseDate)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium">
                        {formatCurrency(decimalToNumber(purchase.total))}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-sm text-green-600">
                        {formatCurrency(decimalToNumber(purchase.amountPaid))}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-sm text-red-600">
                        {formatCurrency(decimalToNumber(purchase.amountDue))}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {(() => {
                        const st = STATUS_MAP[purchase.status] || {
                          label: purchase.status,
                          color: "bg-gray-100 text-gray-700",
                        };
                        return (
                          <span
                            className={`px-2 py-1 rounded-full text-xs font-medium ${st.color}`}
                          >
                            {st.label}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() =>
                            router.push(`/dashboard/purchases/${purchase.id}`)
                          }
                          className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </div>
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

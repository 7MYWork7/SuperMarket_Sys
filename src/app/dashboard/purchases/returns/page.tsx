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
  Plus,
  X,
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
  pagination?: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

interface PurchaseSummaryItem {
  id: string;
  purchaseNumber: string;
  purchaseDate: string;
  total: number;
  supplier: { id: string; nameAr: string };
}

interface PurchaseDetailItem {
  id: string;
  productId: string;
  quantity: number;
  unitCost: number;
  product: { id: string; nameAr: string; sku: string };
}

interface PurchaseDetail {
  id: string;
  purchaseNumber: string;
  supplier: { id: string; nameAr: string };
  items: PurchaseDetailItem[];
  returns?: Array<{
    items: Array<{ productId: string; quantity: number }>;
  }>;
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

  // Create new purchase return modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [purchaseSearch, setPurchaseSearch] = useState("");
  const [purchaseOptions, setPurchaseOptions] = useState<PurchaseSummaryItem[]>([]);
  const [selectedPurchase, setSelectedPurchase] = useState<PurchaseDetail | null>(null);
  const [returnQuantities, setReturnQuantities] = useState<Record<string, string>>({});
  const [refundMethod, setRefundMethod] = useState("CREDIT");
  const [returnNotes, setReturnNotes] = useState("");
  const [isLoadingPurchases, setIsLoadingPurchases] = useState(false);
  const [isSubmittingReturn, setIsSubmittingReturn] = useState(false);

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
      setTotalPages(data.pagination?.totalPages || data.totalPages || 1);
      setTotalItems(data.pagination?.total || data.total || 0);
    } catch (error) {
      toast.error("فشل في جلب مرتجعات المشتريات");
      console.error("Error fetching purchase returns:", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!showCreateModal) return;
    const timer = setTimeout(async () => {
      setIsLoadingPurchases(true);
      try {
        const params = new URLSearchParams({ limit: "15" });
        if (purchaseSearch.trim()) params.set("search", purchaseSearch.trim());
        const res = await fetch(`/api/purchases?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          setPurchaseOptions(data.purchases || []);
        }
      } catch {
        setPurchaseOptions([]);
      } finally {
        setIsLoadingPurchases(false);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [showCreateModal, purchaseSearch]);

  const handleSelectPurchase = async (purchaseId: string) => {
    try {
      const res = await fetch(`/api/purchases/${purchaseId}`);
      if (!res.ok) throw new Error("تعذر جلب تفاصيل فاتورة المشتريات");
      const data = await res.json();
      const detail: PurchaseDetail = data.purchase || data;
      setSelectedPurchase(detail);
      setReturnQuantities({});
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر جلب الفاتورة");
    }
  };

  const handleSubmitPurchaseReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPurchase) {
      toast.error("يرجى اختيار فاتورة مشتريات أولاً");
      return;
    }
    const items = Object.entries(returnQuantities)
      .map(([productId, qty]) => ({
        productId,
        quantity: parseFloat(qty) || 0,
      }))
      .filter((item) => item.quantity > 0);

    if (items.length === 0) {
      toast.error("يرجى تحديد كمية واحدة على الأقل للإرجاع");
      return;
    }

    setIsSubmittingReturn(true);
    try {
      const res = await fetch("/api/purchases/returns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purchaseId: selectedPurchase.id,
          items,
          refundMethod,
          notes: returnNotes.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "فشل في إنشاء مرتجع المشتريات");
      }
      toast.success("تم تسجيل مرتجع المشتريات بنجاح");
      setShowCreateModal(false);
      setSelectedPurchase(null);
      setReturnQuantities({});
      setReturnNotes("");
      fetchReturns();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في إنشاء المرتجع");
    } finally {
      setIsSubmittingReturn(false);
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
          <button
            onClick={() => {
              setSelectedPurchase(null);
              setReturnQuantities({});
              setReturnNotes("");
              setShowCreateModal(true);
            }}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
          >
            <Plus className="w-4 h-4" />
            مرتجع مشتريات جديد
          </button>
        </div>
      </div>

      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-card rounded-xl p-6 shadow-sm border w-full max-w-2xl max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">إنشاء مرتجع مشتريات</h2>
              <button
                onClick={() => setShowCreateModal(false)}
                className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!selectedPurchase ? (
              <div className="space-y-3">
                <input
                  type="text"
                  value={purchaseSearch}
                  onChange={(e) => setPurchaseSearch(e.target.value)}
                  placeholder="ابحث برقم فاتورة المشتريات..."
                  className="w-full px-4 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                />
                {isLoadingPurchases ? (
                  <p className="text-center py-4 text-sm text-muted-foreground">جاري التحميل...</p>
                ) : purchaseOptions.length === 0 ? (
                  <p className="text-center py-4 text-sm text-muted-foreground">لا توجد فواتير مشتريات</p>
                ) : (
                  <div className="divide-y border rounded-lg max-h-64 overflow-y-auto">
                    {purchaseOptions.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectPurchase(p.id)}
                        className="w-full p-3 text-right hover:bg-accent flex items-center justify-between"
                      >
                        <div>
                          <p className="font-medium text-sm">{p.purchaseNumber}</p>
                          <p className="text-xs text-muted-foreground">{p.supplier?.nameAr}</p>
                        </div>
                        <div className="text-left text-sm">
                          <p className="font-semibold">{formatCurrency(decimalToNumber(p.total))}</p>
                          <p className="text-xs text-muted-foreground">{formatDateTime(p.purchaseDate)}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={handleSubmitPurchaseReturn} className="space-y-4">
                <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                  <div>
                    <p className="font-medium">{selectedPurchase.purchaseNumber}</p>
                    <p className="text-xs text-muted-foreground">
                      المورد: {selectedPurchase.supplier?.nameAr}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPurchase(null)}
                    className="text-xs text-primary hover:underline"
                  >
                    تغيير الفاتورة
                  </button>
                </div>

                <div className="border rounded-lg overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-muted">
                      <tr>
                        <th className="px-3 py-2 text-right">المنتج</th>
                        <th className="px-3 py-2 text-right">المشترى</th>
                        <th className="px-3 py-2 text-right">المتاح للإرجاع</th>
                        <th className="px-3 py-2 text-right">كمية الإرجاع</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedPurchase.items.map((item) => {
                        const alreadyReturned = (selectedPurchase.returns || []).reduce(
                          (sum, ret) =>
                            sum +
                            ret.items
                              .filter((ri) => ri.productId === item.productId)
                              .reduce((s, ri) => s + decimalToNumber(ri.quantity), 0),
                          0
                        );
                        const purchasedQty = decimalToNumber(item.quantity);
                        const maxReturnable = Math.max(0, purchasedQty - alreadyReturned);

                        return (
                          <tr key={item.id} className="border-t">
                            <td className="px-3 py-2">{item.product.nameAr}</td>
                            <td className="px-3 py-2">{purchasedQty}</td>
                            <td className="px-3 py-2">{maxReturnable}</td>
                            <td className="px-3 py-2">
                              <input
                                type="number"
                                step="0.001"
                                min="0"
                                max={maxReturnable}
                                disabled={maxReturnable <= 0}
                                value={returnQuantities[item.productId] || ""}
                                onChange={(e) =>
                                  setReturnQuantities({
                                    ...returnQuantities,
                                    [item.productId]: e.target.value,
                                  })
                                }
                                placeholder="0"
                                className="w-24 px-2 py-1 border rounded text-center"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">طريقة التسوية / الاسترداد</label>
                    <select
                      value={refundMethod}
                      onChange={(e) => setRefundMethod(e.target.value)}
                      className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    >
                      <option value="CREDIT">خصم من رصيد المورد (آجل)</option>
                      <option value="CASH">استرداد نقدي</option>
                      <option value="BANK_TRANSFER">تحويل بنكي</option>
                      <option value="CARD">بطاقة</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">ملاحظات</label>
                    <input
                      type="text"
                      value={returnNotes}
                      onChange={(e) => setReturnNotes(e.target.value)}
                      className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={isSubmittingReturn}
                    className="px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50"
                  >
                    {isSubmittingReturn ? "جاري التسجيل..." : "تأكيد المرتجع"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="px-6 py-2 border rounded-lg hover:bg-muted"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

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
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  رقم المرجع
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  رقم الفاتورة
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  المورد
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  التاريخ
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  المجموع
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  طريقة الاسترداد
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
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

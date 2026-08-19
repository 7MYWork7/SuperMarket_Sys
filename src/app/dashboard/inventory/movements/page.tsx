"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  ArrowRightLeft,
  Package,
  Filter,
} from "lucide-react";
import { formatNumber } from "@/lib/utils";

interface StockMovement {
  id: string;
  productId: string;
  warehouseId: string;
  movementType: string;
  quantity: number;
  quantityBefore: number;
  quantityAfter: number;
  unitCost: number | null;
  totalCost: number | null;
  referenceType: string | null;
  referenceId: string | null;
  notes: string | null;
  createdAt: string;
  product: {
    id: string;
    nameAr: string;
    sku: string;
    unit: { nameAr: string };
  };
  warehouse: {
    id: string;
    nameAr: string;
    code: string;
  };
  user: {
    id: string;
    fullName: string;
  };
}

interface Warehouse {
  id: string;
  nameAr: string;
  code: string;
}

const MOVEMENT_TYPES: Record<string, string> = {
  PURCHASE: "شراء",
  SALE: "بيع",
  RETURN_PURCHASE: "مرتجع شراء",
  RETURN_SALE: "مرتجع بيع",
  ADJUSTMENT: "تسوية",
  TRANSFER_IN: "تحويل وارد",
  TRANSFER_OUT: "تحويل صادر",
  DAMAGE: "تلف",
  EXPIRED: "انتهاء صلاحية",
  OPENING_BALANCE: "رصيد افتتاحي",
};

function getMovementTypeColor(type: string) {
  const inTypes = ["PURCHASE", "RETURN_SALE", "TRANSFER_IN", "OPENING_BALANCE"];
  const outTypes = ["SALE", "RETURN_PURCHASE", "TRANSFER_OUT", "DAMAGE", "EXPIRED"];
  if (inTypes.includes(type)) return "text-green-600";
  if (outTypes.includes(type)) return "text-red-600";
  return "text-blue-600";
}

export default function StockMovementsPage() {
  const { data: session } = useSession();
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedWarehouse, setSelectedWarehouse] = useState("");
  const [selectedType, setSelectedType] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const fetchMovements = async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({
        page: currentPage.toString(),
        limit: "20",
      });
      if (selectedWarehouse) params.set("warehouseId", selectedWarehouse);
      if (selectedType) params.set("type", selectedType);
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);

      const res = await fetch(`/api/inventory/movements?${params}`);
      const data = await res.json();
      setMovements(data.movements || []);
      setTotalPages(data.pagination?.totalPages || 1);
      setTotal(data.pagination?.total || 0);
    } catch {
      toast.error("فشل في جلب حركات المخزون");
    } finally {
      setIsLoading(false);
    }
  };

  const fetchWarehouses = async () => {
    try {
      const res = await fetch("/api/warehouses");
      const data = await res.json();
      setWarehouses(data.warehouses || []);
    } catch {
      toast.error("فشل في جلب المستودعات");
    }
  };

  useEffect(() => {
    if (session) fetchWarehouses();
  }, [session]);

  useEffect(() => {
    if (session) fetchMovements();
  }, [session, currentPage, selectedWarehouse, selectedType, dateFrom, dateTo]);

  const filteredMovements = movements.filter(
    (m) =>
      !searchTerm ||
      m.product.nameAr.includes(searchTerm) ||
      m.product.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.user.fullName.includes(searchTerm) ||
      (m.notes && m.notes.includes(searchTerm))
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">حركات المخزون</h1>
          <p className="text-muted-foreground">
            سجل جميع حركات الإدخال والإخراج والتحويل في المخزون
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchMovements}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            تحديث
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-card rounded-xl p-6 shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <Filter className="w-4 h-4 text-muted-foreground" />
          <span className="text-sm font-medium">التصفية</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="بحث بالمنتج، SKU، المستخدم..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <select
            value={selectedWarehouse}
            onChange={(e) => {
              setSelectedWarehouse(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="">جميع المستودعات</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.nameAr}
              </option>
            ))}
          </select>
          <select
            value={selectedType}
            onChange={(e) => {
              setSelectedType(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="">جميع الأنواع</option>
            {Object.entries(MOVEMENT_TYPES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            placeholder="من تاريخ"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            placeholder="إلى تاريخ"
          />
        </div>
      </div>

      {/* Movements Table */}
      <div className="bg-card rounded-xl shadow-sm overflow-hidden">
        <div className="px-6 py-3 border-b flex items-center justify-between">
          <span className="text-sm text-muted-foreground">
            إجمالي النتائج: {total}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-muted">
              <tr>
                <th className="px-4 py-3 text-right text-sm font-semibold">التاريخ</th>
                <th className="px-4 py-3 text-right text-sm font-semibold">المنتج</th>
                <th className="px-4 py-3 text-right text-sm font-semibold">المستودع</th>
                <th className="px-4 py-3 text-right text-sm font-semibold">نوع الحركة</th>
                <th className="px-4 py-3 text-right text-sm font-semibold">الكمية قبل</th>
                <th className="px-4 py-3 text-right text-sm font-semibold">الكمية بعد</th>
                <th className="px-4 py-3 text-right text-sm font-semibold">المرجع</th>
                <th className="px-4 py-3 text-right text-sm font-semibold">ملاحظات</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="w-5 h-5 animate-spin" />
                      جاري التحميل...
                    </div>
                  </td>
                </tr>
              ) : filteredMovements.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                    لا توجد حركات مخزون
                  </td>
                </tr>
              ) : (
                filteredMovements.map((m) => {
                  const inTypes = ["PURCHASE", "RETURN_SALE", "TRANSFER_IN", "OPENING_BALANCE"];
                  const isPositive = inTypes.includes(m.movementType);
                  return (
                    <tr
                      key={m.id}
                      className="border-t hover:bg-muted/50 transition-colors"
                    >
                      <td className="px-4 py-3 text-sm">
                        {new Date(m.createdAt).toLocaleDateString("ar-EG")}
                      </td>
                      <td className="px-4 py-3">
                        <div>
                          <p className="font-medium text-sm">{m.product.nameAr}</p>
                          <p className="text-xs text-muted-foreground">{m.product.sku}</p>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm">{m.warehouse.nameAr}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {isPositive ? (
                            <ArrowUp className="w-4 h-4 text-green-600" />
                          ) : m.movementType === "ADJUSTMENT" ? (
                            <ArrowRightLeft className="w-4 h-4 text-blue-600" />
                          ) : (
                            <ArrowDown className="w-4 h-4 text-red-600" />
                          )}
                          <span
                            className={`text-sm font-medium ${getMovementTypeColor(
                              m.movementType
                            )}`}
                          >
                            {MOVEMENT_TYPES[m.movementType] || m.movementType}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {formatNumber(m.quantityBefore, 3)}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {formatNumber(m.quantityAfter, 3)}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {m.referenceType ? (
                          <span className="px-2 py-1 bg-muted rounded text-xs">
                            {m.referenceType}
                          </span>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm max-w-[200px] truncate">
                        {m.notes || "-"}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage === 1}
            className="p-2 border rounded-lg disabled:opacity-50 hover:bg-muted"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <span className="px-4 py-2">
            صفحة {currentPage} من {totalPages}
          </span>
          <button
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage >= totalPages}
            className="p-2 border rounded-lg disabled:opacity-50 hover:bg-muted"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

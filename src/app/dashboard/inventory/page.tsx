"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  Search,
  Filter,
  Package,
  Warehouse,
  AlertTriangle,
  Plus,
  Eye,
  Edit2,
  Trash2,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  MoreVertical,
  DollarSign,
  X,
} from "lucide-react";
import { formatCurrency, formatNumber, decimalToNumber } from "@/lib/utils";

interface Product {
  id: string;
  sku: string;
  name: string;
  nameAr: string;
  barcode?: string;
  category: {
    id: string;
    name: string;
    nameAr: string;
  };
  brand?: {
    id: string;
    name: string;
    nameAr: string;
  };
  unit: {
    id: string;
    name: string;
    nameAr: string;
  };
  costPrice: number;
  sellingPrice: number;
  reorderLevel: number;
  trackInventory: boolean;
}

interface Warehouse {
  id: string;
  name: string;
  nameAr: string;
  code: string;
}

interface Stock {
  id: string;
  productId: string;
  warehouseId: string;
  quantity: number;
  availableQuantity: number;
  reservedQuantity: number;
  avgCost: number;
  totalValue: number;
  product: Product;
  warehouse: Warehouse;
}

interface InventoryStats {
  totalProducts: number;
  totalWarehouses: number;
  totalValue: number;
  lowStockItems: number;
  outOfStockItems: number;
}

export default function InventoryPage() {
  const { data: session } = useSession();
  const [stock, setStock] = useState<Stock[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [stats, setStats] = useState<InventoryStats>({
    totalProducts: 0,
    totalWarehouses: 0,
    totalValue: 0,
    lowStockItems: 0,
    outOfStockItems: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedWarehouse, setSelectedWarehouse] = useState<string>("");
  const [showLowStockOnly, setShowLowStockOnly] = useState(false);
  const [showOutOfStockOnly, setShowOutOfStockOnly] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(20);
  const [sortBy, setSortBy] = useState<"name" | "quantity" | "value">("name");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");

  // Detail modal state
  const [selectedStock, setSelectedStock] = useState<Stock | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);

  // Edit modal state
  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState({
    adjustmentType: "ADD" as "ADD" | "DEDUCT",
    quantity: 0,
    reason: "",
  });
  const [isSaving, setIsSaving] = useState(false);

  const handleViewDetail = (stock: Stock) => {
    setSelectedStock(stock);
    setShowDetailModal(true);
  };

  const handleEditStock = (stock: Stock) => {
    setSelectedStock(stock);
    setEditForm({ adjustmentType: "ADD", quantity: 0, reason: "" });
    setShowEditModal(true);
  };

  const handleSaveAdjustment = async () => {
    if (!selectedStock || editForm.quantity <= 0) {
      toast.error("يرجى إدخال كمية صحيحة");
      return;
    }

    setIsSaving(true);
    try {
      const res = await fetch("/api/inventory/adjustments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: selectedStock.productId,
          warehouseId: selectedStock.warehouseId,
          type: editForm.adjustmentType,
          quantity: editForm.quantity,
          reason: editForm.reason || `تعديل يدوي - ${editForm.adjustmentType === "ADD" ? "إضافة" : "خصم"}`,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "فشل في حفظ التعديل");
      }

      toast.success("تم تعديل المخزون بنجاح");
      setShowEditModal(false);
      setSelectedStock(null);
      fetchInventory();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في حفظ التعديل");
    } finally {
      setIsSaving(false);
    }
  };

  // Fetch inventory data
  const fetchInventory = async () => {
    setIsLoading(true);
    try {
      const [stockRes, warehousesRes] = await Promise.all([
        fetch(
          `/api/inventory?warehouseId=${selectedWarehouse}&lowStock=${showLowStockOnly}&page=${currentPage}&limit=${itemsPerPage}`
        ),
        fetch("/api/warehouses"),
      ]);

      const stockData = await stockRes.json();
      const warehousesData = await warehousesRes.json();

      setStock(stockData.stock || []);
      setWarehouses(warehousesData.warehouses || []);

      // Calculate stats
      const allStock = stockData.stock || [];
      const totalValue = allStock.reduce(
        (sum: number, s: Stock) => sum + decimalToNumber(s.totalValue),
        0
      );
      const lowStock = allStock.filter(
        (s: Stock) =>
          decimalToNumber(s.availableQuantity) <= s.product.reorderLevel &&
          decimalToNumber(s.availableQuantity) > 0
      ).length;
      const outOfStock = allStock.filter(
        (s: Stock) => decimalToNumber(s.availableQuantity) <= 0
      ).length;

      setStats({
        totalProducts: allStock.length,
        totalWarehouses: warehousesData.warehouses?.length || 0,
        totalValue,
        lowStockItems: lowStock,
        outOfStockItems: outOfStock,
      });
    } catch (error) {
      toast.error("فشل في جلب بيانات المخزون");
      console.error("Error fetching inventory:", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (session) {
      fetchInventory();
    }
  }, [session, selectedWarehouse, showLowStockOnly, currentPage, itemsPerPage]);

  // Filter and sort stock
  const filteredStock = stock
    .filter((s) => {
      const matchesSearch =
        !searchTerm ||
        s.product.nameAr.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.product.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.product.barcode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.warehouse.nameAr.toLowerCase().includes(searchTerm.toLowerCase());

      const matchesWarehouse = !selectedWarehouse || s.warehouseId === selectedWarehouse;

      const matchesLowStock =
        !showLowStockOnly ||
        (decimalToNumber(s.availableQuantity) <= s.product.reorderLevel &&
          decimalToNumber(s.availableQuantity) > 0);

      const matchesOutOfStock =
        !showOutOfStockOnly || decimalToNumber(s.availableQuantity) <= 0;

      return matchesSearch && matchesWarehouse && matchesLowStock && matchesOutOfStock;
    })
    .sort((a, b) => {
      switch (sortBy) {
        case "name":
          return sortOrder === "asc"
            ? a.product.nameAr.localeCompare(b.product.nameAr)
            : b.product.nameAr.localeCompare(a.product.nameAr);
        case "quantity":
          const aQty = decimalToNumber(a.availableQuantity);
          const bQty = decimalToNumber(b.availableQuantity);
          return sortOrder === "asc" ? aQty - bQty : bQty - aQty;
        case "value":
          const aVal = decimalToNumber(a.totalValue);
          const bVal = decimalToNumber(b.totalValue);
          return sortOrder === "asc" ? aVal - bVal : bVal - aVal;
        default:
          return 0;
      }
    });

  // Pagination
  const totalPages = Math.ceil(filteredStock.length / itemsPerPage);
  const paginatedStock = filteredStock.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const handleSort = (column: "name" | "quantity" | "value") => {
    if (sortBy === column) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortBy(column);
      setSortOrder("asc");
    }
  };

  const getSortIcon = (column: "name" | "quantity" | "value") => {
    if (sortBy !== column) return null;
    return sortOrder === "asc" ? "↑" : "↓";
  };

  const getStockStatus = (quantity: number, reorderLevel: number) => {
    if (quantity <= 0) return { label: "نافد", color: "bg-red-100 text-red-700" };
    if (quantity <= reorderLevel) return { label: "منخفض", color: "bg-yellow-100 text-yellow-700" };
    return { label: "جيد", color: "bg-green-100 text-green-700" };
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">إدارة المخزون</h1>
          <p className="text-muted-foreground">
            عرض ومراقبة مخزون جميع المنتجات في جميع المستودعات
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchInventory}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            تحديث
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-card rounded-xl p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">إجمالي المنتجات</p>
              <p className="text-2xl font-bold text-foreground">{stats.totalProducts}</p>
            </div>
            <div className="p-3 bg-blue-100 rounded-lg">
              <Package className="w-6 h-6 text-blue-600" />
            </div>
          </div>
        </div>

        <div className="bg-card rounded-xl p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">قيمة المخزون</p>
              <p className="text-2xl font-bold text-foreground">
                {formatCurrency(stats.totalValue)}
              </p>
            </div>
            <div className="p-3 bg-green-100 rounded-lg">
              <DollarSign className="w-6 h-6 text-green-600" />
            </div>
          </div>
        </div>

        <div className="bg-card rounded-xl p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">منخفض المخزون</p>
              <p className="text-2xl font-bold text-yellow-600">
                {stats.lowStockItems}
              </p>
            </div>
            <div className="p-3 bg-yellow-100 rounded-lg">
              <AlertTriangle className="w-6 h-6 text-yellow-600" />
            </div>
          </div>
        </div>

        <div className="bg-card rounded-xl p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">نافد المخزون</p>
              <p className="text-2xl font-bold text-red-600">
                {stats.outOfStockItems}
              </p>
            </div>
            <div className="p-3 bg-red-100 rounded-lg">
              <X className="w-6 h-6 text-red-600" />
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-card rounded-xl p-6 shadow-sm space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="بحث بالمنتج، باركود، SKU..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-10 pr-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          {/* Warehouse Filter */}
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

          {/* Low Stock Filter */}
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={showLowStockOnly}
              onChange={(e) => {
                setShowLowStockOnly(e.target.checked);
                setShowOutOfStockOnly(false);
                setCurrentPage(1);
              }}
              className="w-4 h-4"
            />
            <span>منخفض المخزون فقط</span>
          </label>

          {/* Out of Stock Filter */}
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={showOutOfStockOnly}
              onChange={(e) => {
                setShowOutOfStockOnly(e.target.checked);
                setShowLowStockOnly(false);
                setCurrentPage(1);
              }}
              className="w-4 h-4"
            />
            <span>نافد المخزون فقط</span>
          </label>
        </div>

        <div className="flex items-center justify-between pt-4">
          <div className="flex items-center gap-4">
            <span className="text-sm text-muted-foreground">
              عرض {itemsPerPage} من {filteredStock.length} عنصر
            </span>
          </div>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="bg-card rounded-xl shadow-sm overflow-hidden">
        <table className="w-full">
          <thead className="bg-muted">
            <tr>
              <th
                className="px-4 py-3 text-left text-sm font-semibold cursor-pointer hover:bg-muted/50"
                onClick={() => handleSort("name")}
              >
                <div className="flex items-center gap-1">
                  المنتج
                  {getSortIcon("name")}
                </div>
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold">
                المستودع
              </th>
              <th
                className="px-4 py-3 text-left text-sm font-semibold cursor-pointer hover:bg-muted/50"
                onClick={() => handleSort("quantity")}
              >
                <div className="flex items-center gap-1">
                  الكمية المتاحة
                  {getSortIcon("quantity")}
                </div>
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold">
                الكمية المحجوزة
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold">
                مستوى إعادة الطلب
              </th>
              <th
                className="px-4 py-3 text-left text-sm font-semibold cursor-pointer hover:bg-muted/50"
                onClick={() => handleSort("value")}
              >
                <div className="flex items-center gap-1">
                  قيمة المخزون
                  {getSortIcon("value")}
                </div>
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold">
                الحالة
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold">
                الإجراءات
              </th>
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
            ) : paginatedStock.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                  لا يوجد مخزون لعرضه
                </td>
              </tr>
            ) : (
              paginatedStock.map((s) => {
                const product = s.product;
                const warehouse = s.warehouse;
                const availableQty = decimalToNumber(s.availableQuantity);
                const reservedQty = decimalToNumber(s.reservedQuantity);
                const totalValue = decimalToNumber(s.totalValue);
                const status = getStockStatus(availableQty, product.reorderLevel);

                return (
                  <tr
                    key={`${s.productId}-${s.warehouseId}`}
                    className="border-t hover:bg-muted/50 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="space-y-1">
                        <p className="font-medium">{product.nameAr}</p>
                        <p className="text-sm text-muted-foreground">
                          {product.sku}
                          {product.barcode && ` | ${product.barcode}`}
                        </p>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-sm">{warehouse.nameAr}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium">
                        {formatNumber(availableQty, 3)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-sm text-muted-foreground">
                        {formatNumber(reservedQty, 3)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-sm">
                        {formatNumber(product.reorderLevel, 0)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-green-600">
                        {formatCurrency(totalValue)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-1 rounded-full text-xs font-medium ${status.color}`}
                      >
                        {status.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleViewDetail(s)}
                          className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors"
                          title="عرض التفاصيل"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleEditStock(s)}
                          className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors"
                          title="تعديل المخزون"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {filteredStock.length > itemsPerPage && (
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
              صفحة {currentPage} من {Math.ceil(filteredStock.length / itemsPerPage)}
            </span>
            <button
              onClick={() =>
                setCurrentPage((p) =>
                  Math.min(Math.ceil(filteredStock.length / itemsPerPage), p + 1)
                )
              }
              disabled={
                currentPage >= Math.ceil(filteredStock.length / itemsPerPage)
              }
              className="p-2 border rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-muted transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          <select
            value={itemsPerPage}
            onChange={(e) => {
              setItemsPerPage(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value={10}>10 لكل صفحة</option>
            <option value={20}>20 لكل صفحة</option>
            <option value={50}>50 لكل الصفحة</option>
            <option value={100}>100 لكل الصفحة</option>
          </select>
        </div>
      )}

      {/* Detail Modal */}
      {showDetailModal && selectedStock && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-card rounded-xl p-6 w-full max-w-lg mx-4 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-foreground">تفاصيل المخزون</h3>
              <button
                onClick={() => { setShowDetailModal(false); setSelectedStock(null); }}
                className="p-1 hover:bg-muted rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="bg-muted/50 rounded-lg p-4">
                <p className="text-sm text-muted-foreground mb-1">المنتج</p>
                <p className="font-medium text-lg">{selectedStock.product.nameAr}</p>
                <p className="text-sm text-muted-foreground">{selectedStock.product.sku}</p>
                {selectedStock.product.barcode && (
                  <p className="text-sm text-muted-foreground font-mono">{selectedStock.product.barcode}</p>
                )}
              </div>

              <div className="bg-muted/50 rounded-lg p-4">
                <p className="text-sm text-muted-foreground mb-1">المستودع</p>
                <p className="font-medium">{selectedStock.warehouse.nameAr}</p>
                <p className="text-sm text-muted-foreground">{selectedStock.warehouse.code}</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-muted/50 rounded-lg p-4">
                  <p className="text-sm text-muted-foreground mb-1">الكمية المتاحة</p>
                  <p className="text-2xl font-bold text-foreground">
                    {formatNumber(decimalToNumber(selectedStock.availableQuantity), 3)}
                  </p>
                </div>
                <div className="bg-muted/50 rounded-lg p-4">
                  <p className="text-sm text-muted-foreground mb-1">الكمية المحجوزة</p>
                  <p className="text-2xl font-bold text-yellow-600">
                    {formatNumber(decimalToNumber(selectedStock.reservedQuantity), 3)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-muted/50 rounded-lg p-4">
                  <p className="text-sm text-muted-foreground mb-1">متوسط التكلفة</p>
                  <p className="font-medium">{formatCurrency(decimalToNumber(selectedStock.avgCost))}</p>
                </div>
                <div className="bg-muted/50 rounded-lg p-4">
                  <p className="text-sm text-muted-foreground mb-1">قيمة المخزون</p>
                  <p className="font-medium text-green-600">{formatCurrency(decimalToNumber(selectedStock.totalValue))}</p>
                </div>
              </div>

              <div className="bg-muted/50 rounded-lg p-4">
                <p className="text-sm text-muted-foreground mb-1">مستوى إعادة الطلب</p>
                <p className="font-medium">{selectedStock.product.reorderLevel} وحدة</p>
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-6">
              <button
                onClick={() => { setShowDetailModal(false); setSelectedStock(null); }}
                className="px-4 py-2 border rounded-lg hover:bg-muted"
              >
                إغلاق
              </button>
              <button
                onClick={() => {
                  setShowDetailModal(false);
                  handleEditStock(selectedStock);
                }}
                className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
              >
                تعديل المخزون
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {showEditModal && selectedStock && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-card rounded-xl p-6 w-full max-w-md mx-4 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-foreground">تعديل المخزون</h3>
              <button
                onClick={() => { setShowEditModal(false); setSelectedStock(null); }}
                className="p-1 hover:bg-muted rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-muted/50 rounded-lg p-3 mb-4">
              <p className="font-medium">{selectedStock.product.nameAr}</p>
              <p className="text-sm text-muted-foreground">
                الكمية الحالية: {formatNumber(decimalToNumber(selectedStock.availableQuantity), 3)}
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">نوع التعديل</label>
                <div className="flex gap-2">
                  <button
                    onClick={() => setEditForm({ ...editForm, adjustmentType: "ADD" })}
                    className={`flex-1 px-4 py-2 rounded-lg border transition-colors ${
                      editForm.adjustmentType === "ADD"
                        ? "bg-green-100 border-green-500 text-green-700"
                        : "hover:bg-muted"
                    }`}
                  >
                    إضافة
                  </button>
                  <button
                    onClick={() => setEditForm({ ...editForm, adjustmentType: "DEDUCT" })}
                    className={`flex-1 px-4 py-2 rounded-lg border transition-colors ${
                      editForm.adjustmentType === "DEDUCT"
                        ? "bg-red-100 border-red-500 text-red-700"
                        : "hover:bg-muted"
                    }`}
                  >
                    خصم
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">الكمية</label>
                <input
                  type="number"
                  value={editForm.quantity || ""}
                  onChange={(e) => setEditForm({ ...editForm, quantity: Number(e.target.value) })}
                  className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  min="0"
                  step="0.001"
                  placeholder="أدخل الكمية"
                />
                {editForm.adjustmentType === "ADD" && (
                  <p className="text-sm text-muted-foreground mt-1">
                    ستكون الكمية الجديدة: {formatNumber(decimalToNumber(selectedStock.availableQuantity) + editForm.quantity, 3)}
                  </p>
                )}
                {editForm.adjustmentType === "DEDUCT" && (
                  <p className="text-sm text-muted-foreground mt-1">
                    ستكون الكمية الجديدة: {formatNumber(Math.max(0, decimalToNumber(selectedStock.availableQuantity) - editForm.quantity), 3)}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">السبب</label>
                <input
                  type="text"
                  value={editForm.reason}
                  onChange={(e) => setEditForm({ ...editForm, reason: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="سبب التعديل (اختياري)"
                />
              </div>
            </div>

            <div className="flex gap-2 mt-6">
              <button
                onClick={handleSaveAdjustment}
                disabled={isSaving || editForm.quantity <= 0}
                className="flex-1 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50"
              >
                {isSaving ? "جاري الحفظ..." : "حفظ التعديل"}
              </button>
              <button
                onClick={() => { setShowEditModal(false); setSelectedStock(null); }}
                className="px-4 py-2 border rounded-lg hover:bg-muted"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}



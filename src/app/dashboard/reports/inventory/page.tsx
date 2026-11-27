"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useQuery } from "@tanstack/react-query";
import {
  RefreshCw,
  Package,
  AlertTriangle,
  XCircle,
  Download,
} from "lucide-react";
import { formatCurrency, decimalToNumber } from "@/lib/utils";

interface Warehouse {
  id: string;
  nameAr: string;
}

interface InventoryData {
  summary: {
    totalValue: number;
    totalProducts: number;
    lowStockCount: number;
    outOfStockCount: number;
  };
  inventoryByCategory: {
    categoryName: string;
    totalValue: number;
    totalProducts: number;
    totalQuantity: number;
  }[];
  lowStockItems: {
    productId: string;
    productName: string;
    sku: string;
    currentQuantity: number;
    reorderLevel: number;
    reorderQuantity: number;
    warehouseName: string;
  }[];
  outOfStockItems: {
    productId: string;
    productName: string;
    sku: string;
    warehouseName: string;
  }[];
}

export default function InventoryReportPage() {
  const { data: session } = useSession();
  const [warehouseId, setWarehouseId] = useState("");
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);

  const fetchWarehouses = async () => {
    try {
      const res = await fetch("/api/warehouses");
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setWarehouses(data.warehouses || data || []);
    } catch {
      // silent
    }
  };

  useEffect(() => {
    fetchWarehouses();
  }, []);

  const { data, isLoading, refetch } = useQuery<InventoryData>({
    queryKey: ["inventory-report", warehouseId],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (warehouseId) params.set("warehouseId", warehouseId);
      const res = await fetch(`/api/reports/inventory?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch inventory report");
      return res.json();
    },
    enabled: !!session,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">تقرير المخزون</h1>
          <p className="text-muted-foreground">
            حالة المخزون والمنتجات منخفضة والنافدة
          </p>
        </div>
        <button
          onClick={() => refetch()}
          className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted transition-colors"
        >
          <RefreshCw className="w-4 h-4" />
          تحديث
        </button>
      </div>

      {/* Filters */}
      <div className="bg-card rounded-xl p-6 shadow-sm">
        <div className="flex items-center gap-4">
          <label className="text-sm font-medium">المستودع</label>
          <select
            value={warehouseId}
            onChange={(e) => setWarehouseId(e.target.value)}
            className="px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="">جميع المستودعات</option>
            {warehouses.map((wh) => (
              <option key={wh.id} value={wh.id}>
                {wh.nameAr}
              </option>
            ))}
          </select>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-card rounded-xl p-6 shadow-sm animate-pulse">
              <div className="h-4 bg-muted rounded w-24 mb-2" />
              <div className="h-8 bg-muted rounded w-32" />
            </div>
          ))}
        </div>
      ) : data ? (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-card rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">قيمة المخزون</p>
                  <p className="text-2xl font-bold text-foreground">
                    {formatCurrency(decimalToNumber(data.summary.totalValue))}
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
                  <p className="text-sm text-muted-foreground">إجمالي المنتجات</p>
                  <p className="text-2xl font-bold text-foreground">
                    {data.summary.totalProducts}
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
                  <p className="text-sm text-muted-foreground">مخزون منخفض</p>
                  <p className="text-2xl font-bold text-orange-600">
                    {data.summary.lowStockCount}
                  </p>
                </div>
                <div className="p-3 bg-orange-100 rounded-lg">
                  <AlertTriangle className="w-6 h-6 text-orange-600" />
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">نافد من المخزون</p>
                  <p className="text-2xl font-bold text-red-600">
                    {data.summary.outOfStockCount}
                  </p>
                </div>
                <div className="p-3 bg-red-100 rounded-lg">
                  <XCircle className="w-6 h-6 text-red-600" />
                </div>
              </div>
            </div>
          </div>

          {/* Inventory by Category */}
          <div className="bg-card rounded-xl shadow-sm overflow-hidden">
            <div className="p-4 border-b">
              <h3 className="text-lg font-semibold">المخزون حسب التصنيف</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-muted">
                  <tr>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      التصنيف
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      عدد المنتجات
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      الكمية الإجمالية
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      القيمة الإجمالية
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.inventoryByCategory.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-4 py-8 text-center text-muted-foreground"
                      >
                        لا توجد بيانات
                      </td>
                    </tr>
                  ) : (
                    data.inventoryByCategory.map((cat) => (
                      <tr
                        key={cat.categoryName}
                        className="border-t hover:bg-muted/50 transition-colors"
                      >
                        <td className="px-4 py-3 font-medium">
                          {cat.categoryName}
                        </td>
                        <td className="px-4 py-3 text-sm">{cat.totalProducts}</td>
                        <td className="px-4 py-3 text-sm">{cat.totalQuantity}</td>
                        <td className="px-4 py-3 font-medium">
                          {formatCurrency(decimalToNumber(cat.totalValue))}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Low Stock Items */}
          <div className="bg-card rounded-xl shadow-sm overflow-hidden">
            <div className="p-4 border-b">
              <h3 className="text-lg font-semibold text-orange-600">
                المنتجات منخفضة المخزون
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-muted">
                  <tr>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      المنتج
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      الكود
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      المستودع
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      الكمية الحالية
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      حد إعادة الطلب
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      كمية إعادة الطلب
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.lowStockItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-8 text-center text-muted-foreground"
                      >
                        لا توجد منتجات منخفضة المخزون
                      </td>
                    </tr>
                  ) : (
                    data.lowStockItems.map((item) => (
                      <tr
                        key={item.productId}
                        className="border-t hover:bg-muted/50 transition-colors"
                      >
                        <td className="px-4 py-3 font-medium">
                          {item.productName}
                        </td>
                        <td className="px-4 py-3 text-sm text-muted-foreground">
                          {item.sku}
                        </td>
                        <td className="px-4 py-3 text-sm">
                          {item.warehouseName}
                        </td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-1 bg-orange-100 text-orange-700 rounded-full text-xs font-medium">
                            {item.currentQuantity}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm">{item.reorderLevel}</td>
                        <td className="px-4 py-3 text-sm">
                          {item.reorderQuantity}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Out of Stock Items */}
          <div className="bg-card rounded-xl shadow-sm overflow-hidden">
            <div className="p-4 border-b">
              <h3 className="text-lg font-semibold text-red-600">
                المنتجات النافدة من المخزون
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-muted">
                  <tr>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      المنتج
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      الكود
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      المستودع
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.outOfStockItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={3}
                        className="px-4 py-8 text-center text-muted-foreground"
                      >
                        لا توجد منتجات نافدة
                      </td>
                    </tr>
                  ) : (
                    data.outOfStockItems.map((item) => (
                      <tr
                        key={item.productId}
                        className="border-t hover:bg-muted/50 transition-colors"
                      >
                        <td className="px-4 py-3 font-medium">
                          {item.productName}
                        </td>
                        <td className="px-4 py-3 text-sm text-muted-foreground">
                          {item.sku}
                        </td>
                        <td className="px-4 py-3 text-sm">
                          {item.warehouseName}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

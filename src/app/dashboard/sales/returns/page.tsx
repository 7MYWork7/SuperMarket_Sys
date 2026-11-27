"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Search, X, Package, Undo2, Loader2 } from "lucide-react";
import { formatCurrency, formatNumber, formatDateTime } from "@/lib/utils";

interface SaleItem {
  id: string;
  productId: string;
  product: {
    id: string;
    name: string;
    nameAr: string;
    barcode?: string;
    sku: string;
  };
  unitId: string;
  unit: {
    nameAr: string;
  };
  quantity: number;
  unitPrice: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  total: number;
}

interface Sale {
  id: string;
  invoiceNumber: string;
  saleDate: string;
  customer: {
    id: string;
    name: string;
    nameAr: string;
    code: string;
    phone?: string;
  } | null;
  user: {
    id: string;
    fullName: string;
  };
  subtotal: number;
  discount: number;
  taxAmount: number;
  total: number;
  paymentMethod: string;
  items: SaleItem[];
}

interface ReturnItem {
  saleItemId: string;
  productId: string;
  productName: string;
  productNameAr: string;
  unitName: string;
  maxQuantity: number;
  returnQuantity: number;
  unitPrice: number;
  taxRate: number;
}

export default function SalesReturnsPage() {
  const router = useRouter();
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [sale, setSale] = useState<Sale | null>(null);
  const [returnItems, setReturnItems] = useState<ReturnItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notes, setNotes] = useState("");

  // Search for sale by invoice number
  const searchSale = async () => {
    if (!invoiceNumber.trim()) {
      toast.error("يرجى إدخال رقم الفاتورة");
      return;
    }

    setIsSearching(true);
    try {
      const response = await fetch(`/api/sales?search=${encodeURIComponent(invoiceNumber)}`);
      
      if (!response.ok) {
        toast.error("لم يتم العثور على فاتورة بهذا الرقم");
        setSale(null);
        setReturnItems([]);
        return;
      }

      const data = await response.json();
      if (data.sales.length === 0) {
        toast.error("لم يتم العثور على فاتورة بهذا الرقم");
        setSale(null);
        setReturnItems([]);
        return;
      }

      // Get the first sale (should be unique by invoice number)
      const foundSale = data.sales[0];
      setSale(foundSale);
      
      // Initialize return items with all sale items (quantity = 0)
      const items: ReturnItem[] = foundSale.items.map((item: SaleItem) => ({
        saleItemId: item.id,
        productId: item.productId,
        productName: item.product.name,
        productNameAr: item.product.nameAr,
        unitName: item.unit?.nameAr || "",
        maxQuantity: item.quantity,
        returnQuantity: 0,
        unitPrice: item.unitPrice,
        taxRate: item.taxRate,
      }));
      
      setReturnItems(items);
      toast.success(`تم العثور على الفاتورة: ${foundSale.invoiceNumber}`);
    } catch (error) {
      toast.error("حدث خطأ في البحث عن الفاتورة");
      console.error("Error searching sale:", error);
    } finally {
      setIsSearching(false);
    }
  };

  // Update return quantity for an item
  const updateReturnQuantity = (index: number, quantity: number) => {
    const newItems = [...returnItems];
    // Ensure quantity doesn't exceed max or go below 0
    newItems[index].returnQuantity = Math.max(0, Math.min(quantity, newItems[index].maxQuantity));
    setReturnItems(newItems);
  };

  // Calculate return totals
  const returnSubtotal = returnItems.reduce(
    (sum, item) => sum + item.returnQuantity * item.unitPrice,
    0
  );
  const returnTax = returnItems.reduce(
    (sum, item) => sum + (item.returnQuantity * item.unitPrice * item.taxRate) / 100,
    0
  );
  const returnTotal = returnSubtotal + returnTax;

  // Check if there are items to return
  const hasItemsToReturn = returnItems.some((item) => item.returnQuantity > 0);

  // Submit return
  const submitReturn = async () => {
    if (!sale) return;
    if (!hasItemsToReturn) {
      toast.error("يرجى اختيار منتجات للإرجاع");
      return;
    }

    setIsSubmitting(true);
    try {
      const returnData = {
        saleId: sale.id,
        items: returnItems
          .filter((item) => item.returnQuantity > 0)
          .map((item) => ({
            productId: item.productId,
            quantity: item.returnQuantity,
            unitPrice: item.unitPrice,
            taxRate: item.taxRate,
            total: item.returnQuantity * item.unitPrice + 
                  (item.returnQuantity * item.unitPrice * item.taxRate) / 100,
          })),
        subtotal: returnSubtotal,
        taxAmount: returnTax,
        total: returnTotal,
        refundMethod: "CASH", // Default, can be made configurable
        notes,
      };

      const response = await fetch("/api/sales/returns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(returnData),
      });

      if (!response.ok) {
        const error = await response.json();
        toast.error(error.error || "فشلت عملية الإرجاع");
        return;
      }

      const result = await response.json();
      toast.success(`تم تسجيل الإرجاع بنجاح - رقم الإرجاع: ${result.returnNumber}`);
      
      // Reset form
      setInvoiceNumber("");
      setSale(null);
      setReturnItems([]);
      setNotes("");
      
    } catch (error) {
      toast.error("حدث خطأ أثناء معالجة الإرجاع");
      console.error("Error submitting return:", error);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Auto-search when invoice number changes (for barcode scanners)
  useEffect(() => {
    if (invoiceNumber.length >= 10) {
      // Likely a barcode scan, auto-search
      searchSale();
    }
  }, [invoiceNumber]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-foreground">مرتجعات المبيعات</h1>
        <p className="text-muted-foreground mt-1">
          البحث عن فاتورة وإرجاع المنتجات
        </p>
      </div>

      {/* Search Section */}
      <div className="bg-card rounded-lg border border-border p-6">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="flex-1">
            <label className="text-sm font-medium text-muted-foreground mb-2 block">
              رقم الفاتورة
            </label>
            <div className="relative">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                onKeyPress={(e) => e.key === "Enter" && searchSale()}
                placeholder="أدخل رقم الفاتورة أو امسح الباركود"
                className="w-full pr-10 pl-4 py-3 bg-background border border-input rounded-md focus:outline-none focus:ring-2 focus:ring-ring"
                disabled={isSearching}
              />
            </div>
          </div>
          <button
            onClick={searchSale}
            disabled={isSearching || !invoiceNumber.trim()}
            className="px-6 py-3 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors self-center"
          >
            {isSearching ? (
              <>
                <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                بحث...
              </>
            ) : (
              "بحث"
            )}
          </button>
        </div>
      </div>

      {/* Sale Information */}
      {sale && (
        <div className="bg-card rounded-lg border border-border p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <div>
              <p className="text-sm text-muted-foreground">رقم الفاتورة</p>
              <p className="font-semibold text-lg">{sale.invoiceNumber}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">التاريخ</p>
              <p className="font-semibold">{formatDateTime(sale.saleDate)}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">الموظف</p>
              <p className="font-semibold">{sale.user.fullName}</p>
            </div>
          </div>

          {sale.customer && (
            <div className="mb-6 p-4 bg-muted/50 rounded-md">
              <p className="text-sm text-muted-foreground">العميل</p>
              <p className="font-semibold">{sale.customer.nameAr}</p>
              {sale.customer.phone && (
                <p className="text-sm text-muted-foreground">{sale.customer.phone}</p>
              )}
            </div>
          )}

          <div className="border-t border-border pt-4">
            <p className="text-sm text-muted-foreground mb-2">إجمالي الفاتورة</p>
            <div className="flex justify-between">
              <span>المجموع الفرعي:</span>
              <span className="font-semibold">{formatCurrency(sale.subtotal)}</span>
            </div>
            {sale.discount > 0 && (
              <div className="flex justify-between text-green-600">
                <span>الخصم:</span>
                <span className="font-semibold">-{formatCurrency(sale.discount)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>الضريبة:</span>
              <span className="font-semibold">{formatCurrency(sale.taxAmount)}</span>
            </div>
            <div className="flex justify-between font-bold text-lg border-t border-border pt-2 mt-2">
              <span>الإجمالي:</span>
              <span>{formatCurrency(sale.total)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Return Items */}
      {sale && (
        <div className="bg-card rounded-lg border border-border p-6">
          <h2 className="text-xl font-semibold mb-4">اختر المنتجات للإرجاع</h2>
          
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="p-3 text-right font-semibold text-muted-foreground">
                    المنتج
                  </th>
                  <th className="p-3 text-right font-semibold text-muted-foreground">
                    الوحدة
                  </th>
                  <th className="p-3 text-right font-semibold text-muted-foreground">
                    الكمية الأصلية
                  </th>
                  <th className="p-3 text-right font-semibold text-muted-foreground">
                    الكمية المراد إرجاعها
                  </th>
                  <th className="p-3 text-right font-semibold text-muted-foreground">
                    السعر
                  </th>
                  <th className="p-3 text-right font-semibold text-muted-foreground">
                    الإجمالي
                  </th>
                </tr>
              </thead>
              <tbody>
                {returnItems.map((item, index) => (
                  <tr key={index} className="border-b border-border hover:bg-accent/50">
                    <td className="p-3">
                      <p className="font-medium">{item.productNameAr}</p>
                      <p className="text-xs text-muted-foreground">{item.productName}</p>
                    </td>
                    <td className="p-3">{item.unitName}</td>
                    <td className="p-3">{formatNumber(item.maxQuantity, 0)}</td>
                    <td className="p-3">
                      <input
                        type="number"
                        min="0"
                        max={item.maxQuantity}
                        value={item.returnQuantity}
                        onChange={(e) => updateReturnQuantity(index, Number(e.target.value))}
                        className="w-20 p-2 border border-input rounded-md bg-background text-center"
                      />
                    </td>
                    <td className="p-3">{formatCurrency(item.unitPrice)}</td>
                    <td className="p-3 font-semibold">
                      {formatCurrency(item.returnQuantity * item.unitPrice)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Return Totals */}
          <div className="border-t border-border pt-4 mt-4">
            <div className="flex justify-between">
              <span>المجموع الفرعي للإرجاع:</span>
              <span className="font-semibold">{formatCurrency(returnSubtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span>الضريبة:</span>
              <span className="font-semibold">{formatCurrency(returnTax)}</span>
            </div>
            <div className="flex justify-between font-bold text-lg border-t border-border pt-2 mt-2">
              <span>إجمالي الإرجاع:</span>
              <span>{formatCurrency(returnTotal)}</span>
            </div>
          </div>

          {/* Notes */}
          <div className="mt-6">
            <label className="text-sm font-medium text-muted-foreground mb-2 block">
              ملاحظات (اختياري)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="أدخل سبب الإرجاع أو أي ملاحظات أخرى"
              className="w-full p-3 bg-background border border-input rounded-md focus:outline-none focus:ring-2 focus:ring-ring min-h-[100px]"
            />
          </div>

          {/* Actions */}
          <div className="flex gap-4 mt-6">
            <button
              onClick={submitReturn}
              disabled={isSubmitting || !hasItemsToReturn}
              className="flex-1 px-6 py-3 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  جاري المعالجة...
                </>
              ) : (
                <>
                  <Undo2 className="w-5 h-5" />
                  تسجيل الإرجاع
                </>
              )}
            </button>
            <button
              onClick={() => {
                setInvoiceNumber("");
                setSale(null);
                setReturnItems([]);
                setNotes("");
              }}
              className="px-6 py-3 bg-secondary text-foreground rounded-md hover:bg-secondary/80 transition-colors flex items-center gap-2"
            >
              <X className="w-5 h-5" />
             مسح
            </button>
          </div>
        </div>
      )}

      {/* Empty State */}
      {!sale && invoiceNumber && (
        <div className="bg-card rounded-lg border border-border p-8 text-center text-muted-foreground">
          <Package className="w-12 h-12 mx-auto mb-4 opacity-50" />
          <p>لم يتم العثور على فاتورة برقم: {invoiceNumber}</p>
          <p className="text-sm mt-1">جرب رقم فاتورة آخر</p>
        </div>
      )}

      {!sale && !invoiceNumber && (
        <div className="bg-card rounded-lg border border-border p-8 text-center text-muted-foreground">
          <Search className="w-12 h-12 mx-auto mb-4 opacity-50" />
          <p>أدخل رقم الفاتورة للبدء في عملية الإرجاع</p>
        </div>
      )}
    </div>
  );
}

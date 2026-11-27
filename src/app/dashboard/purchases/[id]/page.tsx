"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  RefreshCw,
  ArrowRight,
  Printer,
  Truck,
  CreditCard,
  Package,
  Undo2,
} from "lucide-react";
import {
  formatCurrency,
  decimalToNumber,
  formatDateTime,
  escapeHtml,
  printHtmlDocument,
} from "@/lib/utils";

interface PurchaseItem {
  id: string;
  product: {
    id: string;
    name: string;
    nameAr: string;
    sku: string;
  };
  unit: {
    nameAr: string;
  };
  quantity: number;
  unitCost: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  batchNumber?: string | null;
  expiryDate?: string | null;
}

interface PurchasePayment {
  id: string;
  paymentMethod: string;
  amount: number;
  reference?: string;
  notes?: string;
  createdAt: string;
}

interface PurchaseReturn {
  id: string;
  returnNumber: string;
  returnDate: string;
  subtotal: number;
  taxAmount: number;
  total: number;
  refundMethod: string;
  notes?: string;
  items: {
    id: string;
    product: { nameAr: string; name: string };
    quantity: number;
    unitCost: number;
    total: number;
  }[];
}

interface Purchase {
  id: string;
  purchaseNumber: string;
  purchaseDate: string;
  supplier: {
    id: string;
    nameAr: string;
    name: string;
    code: string;
    phone?: string;
    address?: string;
    taxNumber?: string;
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
  subtotal: number;
  discount: number;
  discountPercent: number;
  taxAmount: number;
  shippingCost: number;
  total: number;
  paymentMethod: string;
  amountPaid: number;
  amountDue: number;
  status: string;
  notes?: string;
  items: PurchaseItem[];
  payments: PurchasePayment[];
  returns: PurchaseReturn[];
}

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

export default function PurchaseDetailPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const params = useParams();
  const purchaseId = params.id as string;

  const [purchase, setPurchase] = useState<Purchase | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchPurchase = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/purchases/${purchaseId}`);
      if (!res.ok) throw new Error("Failed to fetch purchase");
      const data = await res.json();
      setPurchase(data.purchase || data);
    } catch (error) {
      toast.error("فشل في جلب تفاصيل فاتورة المشتريات");
      console.error("Error fetching purchase:", error);
    } finally {
      setIsLoading(false);
    }
  }, [purchaseId]);

  useEffect(() => {
    if (session && purchaseId) fetchPurchase();
  }, [session, purchaseId, fetchPurchase]);

  const handlePrint = () => {
    if (!purchase) return;

    const statusLabel = STATUS_MAP[purchase.status]?.label || purchase.status;
    const rowsHtml = purchase.items
      .map(
        (item, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td>${escapeHtml(item.product.nameAr)}<br/><small style="color:#666">${escapeHtml(item.product.sku)}</small></td>
            <td>${escapeHtml(item.unit?.nameAr || "-")}</td>
            <td>${escapeHtml(decimalToNumber(item.quantity))}</td>
            <td>${escapeHtml(formatCurrency(decimalToNumber(item.unitCost)))}</td>
            <td>${escapeHtml(formatCurrency(decimalToNumber(item.discount)))}</td>
            <td>${escapeHtml(decimalToNumber(item.taxRate))}%</td>
            <td>${escapeHtml(item.batchNumber || "-")}${item.expiryDate ? `<br/><small style="color:#666">${escapeHtml(new Date(item.expiryDate).toLocaleDateString("ar-EG"))}</small>` : ""}</td>
            <td>${escapeHtml(formatCurrency(decimalToNumber(item.total)))}</td>
          </tr>
        `
      )
      .join("");

    const html = `
      <!DOCTYPE html>
      <html lang="ar" dir="rtl">
      <head>
        <meta charset="UTF-8" />
        <title>فاتورة مشتريات ${escapeHtml(purchase.purchaseNumber)}</title>
        <style>
          body { font-family: Arial, Tahoma, sans-serif; direction: rtl; padding: 24px; color: #111; }
          .header { text-align: center; border-bottom: 2px solid #222; padding-bottom: 12px; margin-bottom: 20px; }
          .header h1 { margin: 0 0 6px; font-size: 22px; }
          .meta { display: flex; justify-content: space-between; gap: 16px; margin-bottom: 18px; font-size: 13px; }
          .box { border: 1px solid #ddd; border-radius: 6px; padding: 10px 14px; flex: 1; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 13px; }
          th, td { border: 1px solid #ddd; padding: 8px; text-align: right; }
          th { background: #f3f4f6; }
          .totals { width: 300px; margin-right: auto; font-size: 14px; }
          .totals div { display: flex; justify-content: space-between; padding: 4px 0; }
          .totals .grand { font-weight: bold; font-size: 16px; border-top: 2px solid #222; padding-top: 8px; margin-top: 6px; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>فاتورة مشتريات</h1>
          <div>رقم الفاتورة: <strong>${escapeHtml(purchase.purchaseNumber)}</strong> | الحالة: ${escapeHtml(statusLabel)}</div>
          <div>التاريخ: ${escapeHtml(formatDateTime(purchase.purchaseDate))}</div>
        </div>
        <div class="meta">
          <div class="box">
            <strong>المورد:</strong> ${escapeHtml(purchase.supplier.nameAr)}<br/>
            ${purchase.supplier.phone ? `<strong>الهاتف:</strong> ${escapeHtml(purchase.supplier.phone)}` : ""}
          </div>
          <div class="box">
            <strong>الحالة:</strong> ${escapeHtml(statusLabel)}
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>المنتج</th>
              <th>الوحدة</th>
              <th>الكمية</th>
              <th>التكلفة</th>
              <th>الخصم</th>
              <th>الضريبة</th>
              <th>التشغيلة / الصلاحية</th>
              <th>الإجمالي</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div class="totals">
          <div><span>المجموع الفرعي:</span><span>${escapeHtml(formatCurrency(decimalToNumber(purchase.subtotal)))}</span></div>
          ${decimalToNumber(purchase.discount) > 0 ? `<div><span>الخصم:</span><span>-${escapeHtml(formatCurrency(decimalToNumber(purchase.discount)))}</span></div>` : ""}
          <div><span>الضريبة:</span><span>${escapeHtml(formatCurrency(decimalToNumber(purchase.taxAmount)))}</span></div>
          ${decimalToNumber(purchase.shippingCost) > 0 ? `<div><span>الشحن:</span><span>${escapeHtml(formatCurrency(decimalToNumber(purchase.shippingCost)))}</span></div>` : ""}
          <div class="grand"><span>الإجمالي:</span><span>${escapeHtml(formatCurrency(decimalToNumber(purchase.total)))}</span></div>
          <div><span>المدفوع:</span><span>${escapeHtml(formatCurrency(decimalToNumber(purchase.amountPaid)))}</span></div>
          <div><span>المتبقي:</span><span>${escapeHtml(formatCurrency(decimalToNumber(purchase.amountDue)))}</span></div>
        </div>
      </body>
      </html>
    `;

    if (!printHtmlDocument(html)) {
      toast.error("يرجى السماح بالنوافذ المنبثقة للطباعة");
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <RefreshCw className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!purchase) {
    return (
      <div className="space-y-6">
        <div className="bg-card rounded-xl p-8 text-center text-muted-foreground">
          لم يتم العثور على فاتورة المشتريات
        </div>
        <div className="flex justify-center">
          <Link
            href="/dashboard/purchases"
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
          >
            <ArrowRight className="w-4 h-4" />
            العودة لقائمة المشتريات
          </Link>
        </div>
      </div>
    );
  }

  const status = STATUS_MAP[purchase.status] || {
    label: purchase.status,
    color: "bg-gray-100 text-gray-700",
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link
            href="/dashboard/purchases"
            className="p-2 border rounded-lg hover:bg-muted transition-colors"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              فاتورة {purchase.purchaseNumber}
            </h1>
            <p className="text-muted-foreground">
              {formatDateTime(purchase.purchaseDate)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`px-3 py-1 rounded-full text-sm font-medium ${status.color}`}
          >
            {status.label}
          </span>
          <button
            onClick={handlePrint}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
          >
            <Printer className="w-4 h-4" />
            طباعة
          </button>
        </div>
      </div>

      {/* Info Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Supplier */}
        <div className="bg-card rounded-xl p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <Truck className="w-5 h-5 text-blue-600" />
            </div>
            <h3 className="font-semibold">معلومات المورد</h3>
          </div>
          <div className="space-y-2 text-sm">
            <p>
              <span className="text-muted-foreground">الاسم:</span>{" "}
              {purchase.supplier.nameAr}
            </p>
            <p>
              <span className="text-muted-foreground">الكود:</span>{" "}
              {purchase.supplier.code}
            </p>
            {purchase.supplier.phone && (
              <p>
                <span className="text-muted-foreground">الهاتف:</span>{" "}
                {purchase.supplier.phone}
              </p>
            )}
            {purchase.supplier.address && (
              <p>
                <span className="text-muted-foreground">العنوان:</span>{" "}
                {purchase.supplier.address}
              </p>
            )}
          </div>
        </div>

        {/* Payment Info */}
        <div className="bg-card rounded-xl p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 bg-green-100 rounded-lg">
              <CreditCard className="w-5 h-5 text-green-600" />
            </div>
            <h3 className="font-semibold">معلومات الدفع</h3>
          </div>
          <div className="space-y-2 text-sm">
            <p>
              <span className="text-muted-foreground">طريقة الدفع:</span>{" "}
              {PAYMENT_METHODS[purchase.paymentMethod] || purchase.paymentMethod}
            </p>
            <p>
              <span className="text-muted-foreground">المدفوع:</span>{" "}
              {formatCurrency(decimalToNumber(purchase.amountPaid))}
            </p>
            <p>
              <span className="text-muted-foreground">المتبقي:</span>{" "}
              <span
                className={
                  decimalToNumber(purchase.amountDue) > 0
                    ? "text-red-600 font-medium"
                    : "text-green-600"
                }
              >
                {formatCurrency(decimalToNumber(purchase.amountDue))}
              </span>
            </p>
          </div>
        </div>

        {/* Financial Summary */}
        <div className="bg-card rounded-xl p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 bg-purple-100 rounded-lg">
              <Package className="w-5 h-5 text-purple-600" />
            </div>
            <h3 className="font-semibold">الملخص المالي</h3>
          </div>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">المجموع الفرعي:</span>
              <span>{formatCurrency(decimalToNumber(purchase.subtotal))}</span>
            </div>
            {decimalToNumber(purchase.discount) > 0 && (
              <div className="flex justify-between text-green-600">
                <span>الخصم:</span>
                <span>
                  -{formatCurrency(decimalToNumber(purchase.discount))}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted-foreground">الضريبة:</span>
              <span>{formatCurrency(decimalToNumber(purchase.taxAmount))}</span>
            </div>
            {decimalToNumber(purchase.shippingCost) > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">مصاريف الشحن:</span>
                <span>
                  {formatCurrency(decimalToNumber(purchase.shippingCost))}
                </span>
              </div>
            )}
            <div className="flex justify-between font-bold text-lg border-t pt-2">
              <span>الإجمالي:</span>
              <span>{formatCurrency(decimalToNumber(purchase.total))}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Items Table */}
      <div className="bg-card rounded-xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b">
          <h3 className="font-semibold">المنتجات</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-muted">
              <tr>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  المنتج
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  الوحدة
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  الكمية
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  سعر الوحدة
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  الخصم
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  الضريبة
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  التشغيلة / الصلاحية
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  الإجمالي
                </th>
              </tr>
            </thead>
            <tbody>
              {purchase.items.map((item) => (
                <tr
                  key={item.id}
                  className="border-t hover:bg-muted/50 transition-colors"
                >
                  <td className="px-4 py-3">
                    <p className="font-medium">{item.product.nameAr}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.product.sku}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-sm">{item.unit.nameAr}</td>
                  <td className="px-4 py-3 text-sm">
                    {decimalToNumber(item.quantity)}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {formatCurrency(decimalToNumber(item.unitCost))}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {decimalToNumber(item.discount) > 0
                      ? formatCurrency(decimalToNumber(item.discount))
                      : "-"}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {decimalToNumber(item.taxRate)}%
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {item.batchNumber && (
                      <div className="font-mono text-muted-foreground">
                        {item.batchNumber}
                      </div>
                    )}
                    {item.expiryDate ? (
                      <div>
                        {new Date(item.expiryDate).toLocaleDateString("ar-EG")}
                      </div>
                    ) : !item.batchNumber ? (
                      "-"
                    ) : null}
                  </td>
                  <td className="px-4 py-3 font-medium">
                    {formatCurrency(decimalToNumber(item.total))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payments */}
      {purchase.payments.length > 0 && (
        <div className="bg-card rounded-xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b">
            <h3 className="font-semibold">المدفوعات</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-muted">
                <tr>
                  <th className="px-4 py-3 text-right text-sm font-semibold">
                    التاريخ
                  </th>
                  <th className="px-4 py-3 text-right text-sm font-semibold">
                    طريقة الدفع
                  </th>
                  <th className="px-4 py-3 text-right text-sm font-semibold">
                    المبلغ
                  </th>
                  <th className="px-4 py-3 text-right text-sm font-semibold">
                    المرجع
                  </th>
                  <th className="px-4 py-3 text-right text-sm font-semibold">
                    ملاحظات
                  </th>
                </tr>
              </thead>
              <tbody>
                {purchase.payments.map((payment) => (
                  <tr
                    key={payment.id}
                    className="border-t hover:bg-muted/50 transition-colors"
                  >
                    <td className="px-4 py-3 text-sm">
                      {formatDateTime(payment.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {PAYMENT_METHODS[payment.paymentMethod] ||
                        payment.paymentMethod}
                    </td>
                    <td className="px-4 py-3 font-medium text-green-600">
                      {formatCurrency(decimalToNumber(payment.amount))}
                    </td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">
                      {payment.reference || "-"}
                    </td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">
                      {payment.notes || "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Returns */}
      {purchase.returns.length > 0 && (
        <div className="bg-card rounded-xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b flex items-center gap-2">
            <Undo2 className="w-4 h-4" />
            <h3 className="font-semibold">المرتجعات</h3>
          </div>
          {purchase.returns.map((ret) => (
            <div key={ret.id} className="p-4 border-t">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <p className="font-medium">{ret.returnNumber}</p>
                  <p className="text-sm text-muted-foreground">
                    {formatDateTime(ret.returnDate)}
                  </p>
                </div>
                <span className="font-bold text-red-600">
                  -{formatCurrency(decimalToNumber(ret.total))}
                </span>
              </div>
              {ret.notes && (
                <p className="text-sm text-muted-foreground">{ret.notes}</p>
              )}
              {ret.items.length > 0 && (
                <div className="mt-2 text-sm">
                  {ret.items.map((ri) => (
                    <p key={ri.id} className="text-muted-foreground">
                      {ri.product.nameAr} × {decimalToNumber(ri.quantity)} ={" "}
                      {formatCurrency(decimalToNumber(ri.total))}
                    </p>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {purchase.notes && (
        <div className="bg-card rounded-xl p-6 shadow-sm">
          <h3 className="font-semibold mb-2">ملاحظات</h3>
          <p className="text-sm text-muted-foreground">{purchase.notes}</p>
        </div>
      )}
    </div>
  );
}

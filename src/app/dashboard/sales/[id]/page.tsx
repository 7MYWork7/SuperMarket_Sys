"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  RefreshCw,
  ArrowRight,
  Printer,
  User,
  CreditCard,
  Package,
  Undo2,
  Receipt,
} from "lucide-react";
import {
  formatCurrency,
  decimalToNumber,
  formatDateTime,
  escapeHtml,
  printHtmlDocument,
} from "@/lib/utils";
import { generateZatcaQrDataUrl } from "@/lib/zatca-qr";
import { printThermalReceipt } from "@/lib/receipt-printer";
import { useStoreSettings } from "@/components/providers/settings-provider";

interface SaleItem {
  id: string;
  product: {
    id: string;
    name: string;
    nameAr: string;
    sku: string;
    barcode?: string;
    unit?: { isDecimal?: boolean };
  };
  unit?: {
    nameAr: string;
    isDecimal?: boolean;
  } | null;
  quantity: number;
  unitPrice: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  total: number;
}

interface SalePayment {
  id: string;
  paymentMethod: string;
  amount: number;
  reference?: string;
  notes?: string;
  createdAt: string;
}

interface SaleReturn {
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
    unitPrice: number;
    total: number;
  }[];
}

interface Sale {
  id: string;
  invoiceNumber: string;
  saleDate: string;
  customer: {
    id: string;
    nameAr: string;
    name: string;
    code: string;
    phone?: string;
    address?: string;
    taxNumber?: string;
    loyaltyPoints?: number;
  } | null;
  warehouse?: {
    id: string;
    nameAr: string;
    code: string;
  } | null;
  user: {
    id: string;
    fullName: string;
  };
  subtotal: number;
  discount: number;
  discountPercent: number;
  promotionDiscount?: number;
  loyaltyPointsEarned?: number;
  loyaltyPointsRedeemed?: number;
  loyaltyDiscount?: number;
  taxAmount: number;
  total: number;
  paymentMethod: string;
  amountPaid: number;
  amountDue: number;
  status: string;
  notes?: string;
  items: SaleItem[];
  payments: SalePayment[];
  returns: SaleReturn[];
}

const STATUS_MAP: Record<string, { label: string; color: string }> = {
  COMPLETED: { label: "مكتملة", color: "bg-green-100 text-green-700" },
  DRAFT: { label: "مسودة", color: "bg-yellow-100 text-yellow-700" },
  CANCELLED: { label: "ملغاة", color: "bg-red-100 text-red-700" },
  RETURNED: { label: "مرجعة", color: "bg-orange-100 text-orange-700" },
};

const PAYMENT_METHODS: Record<string, string> = {
  CASH: "نقدي",
  CARD: "بطاقة",
  BANK_TRANSFER: "تحويل بنكي",
  CREDIT: "آجل",
  MIXED: "مختلط",
};

export default function SaleDetailPage() {
  const { data: session } = useSession();
  const params = useParams();
  const saleId = params.id as string;
  const { settings } = useStoreSettings();

  const [sale, setSale] = useState<Sale | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  const fetchSale = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/sales/${saleId}`);
      if (!res.ok) throw new Error("Failed to fetch sale");
      const data = await res.json();
      setSale(data.sale || data);
    } catch (error) {
      toast.error("فشل في جلب تفاصيل الفاتورة");
      console.error("Error fetching sale:", error);
    } finally {
      setIsLoading(false);
    }
  }, [saleId]);

  useEffect(() => {
    if (session && saleId) fetchSale();
  }, [session, saleId, fetchSale]);

  useEffect(() => {
    if (!sale || settings.enableQrInvoice === "false") {
      setQrDataUrl("");
      return;
    }
    let cancelled = false;
    generateZatcaQrDataUrl({
      sellerName: settings.storeNameAr || settings.storeName || "سوبر ماركت",
      vatNumber: settings.storeTaxNumber || "",
      timestamp: sale.saleDate,
      total: decimalToNumber(sale.total),
      vatTotal: decimalToNumber(sale.taxAmount),
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl("");
      });
    return () => {
      cancelled = true;
    };
  }, [sale, settings]);

  const handlePrint = () => {
    if (!sale) return;

    const statusLabel = STATUS_MAP[sale.status]?.label || sale.status;
    const paymentLabel =
      PAYMENT_METHODS[sale.paymentMethod] || sale.paymentMethod;
    const rowsHtml = sale.items
      .map(
        (item, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td>${escapeHtml(item.product.nameAr)}<br/><small style="color:#666">${escapeHtml(item.product.sku)}</small></td>
            <td>${escapeHtml(item.unit?.nameAr || "-")}</td>
            <td>${escapeHtml(decimalToNumber(item.quantity))}</td>
            <td>${escapeHtml(formatCurrency(decimalToNumber(item.unitPrice)))}</td>
            <td>${escapeHtml(decimalToNumber(item.taxRate))}%</td>
            <td>${escapeHtml(formatCurrency(decimalToNumber(item.total)))}</td>
          </tr>
        `
      )
      .join("");

    const storeTitle = settings.storeNameAr || "فاتورة مبيعات";
    const vatNumber = settings.storeTaxNumber || "";

    const html = `
      <!DOCTYPE html>
      <html lang="ar" dir="rtl">
      <head>
        <meta charset="UTF-8" />
        <title>فاتورة مبيعات ${escapeHtml(sale.invoiceNumber)}</title>
        <style>
          body { font-family: Arial, Tahoma, sans-serif; direction: rtl; padding: 24px; color: #111; }
          .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #222; padding-bottom: 12px; margin-bottom: 20px; }
          .header h1 { margin: 0 0 6px; font-size: 22px; }
          .meta { display: flex; justify-content: space-between; gap: 16px; margin-bottom: 18px; font-size: 13px; }
          .box { border: 1px solid #ddd; border-radius: 6px; padding: 10px 14px; flex: 1; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 13px; }
          th, td { border: 1px solid #ddd; padding: 8px; text-align: right; }
          th { background: #f3f4f6; }
          .totals { width: 320px; margin-right: auto; font-size: 14px; }
          .totals div { display: flex; justify-content: space-between; padding: 4px 0; }
          .totals .grand { font-weight: bold; font-size: 16px; border-top: 2px solid #222; padding-top: 8px; margin-top: 6px; }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <h1>${escapeHtml(storeTitle)} - فاتورة مبيعات</h1>
            <div>رقم الفاتورة: <strong>${escapeHtml(sale.invoiceNumber)}</strong> | الحالة: ${escapeHtml(statusLabel)}</div>
            <div>التاريخ: ${escapeHtml(formatDateTime(sale.saleDate))}</div>
            ${vatNumber ? `<div>الرقم الضريبي: ${escapeHtml(vatNumber)}</div>` : ""}
          </div>
          ${qrDataUrl ? `<img src="${qrDataUrl}" alt="QR" style="width:96px;height:96px;" />` : ""}
        </div>
        <div class="meta">
          <div class="box">
            <strong>العميل:</strong> ${escapeHtml(sale.customer?.nameAr || "عميل عام")}<br/>
            ${sale.customer?.phone ? `<strong>الهاتف:</strong> ${escapeHtml(sale.customer.phone)}<br/>` : ""}
            ${sale.customer?.address ? `<strong>العنوان:</strong> ${escapeHtml(sale.customer.address)}` : ""}
          </div>
          <div class="box">
            <strong>المخزن:</strong> ${escapeHtml(sale.warehouse?.nameAr || "-")}<br/>
            <strong>الكاشير:</strong> ${escapeHtml(sale.user?.fullName || "-")}<br/>
            <strong>طريقة الدفع:</strong> ${escapeHtml(paymentLabel)}
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>المنتج</th>
              <th>الوحدة</th>
              <th>الكمية</th>
              <th>السعر</th>
              <th>الضريبة</th>
              <th>الإجمالي</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div class="totals">
          <div><span>المجموع الفرعي:</span><span>${escapeHtml(formatCurrency(decimalToNumber(sale.subtotal)))}</span></div>
          ${decimalToNumber(sale.promotionDiscount) > 0 ? `<div><span>خصم العروض الترويجية:</span><span>-${escapeHtml(formatCurrency(decimalToNumber(sale.promotionDiscount)))}</span></div>` : ""}
          ${decimalToNumber(sale.loyaltyDiscount) > 0 ? `<div><span>خصم نقاط الولاء:</span><span>-${escapeHtml(formatCurrency(decimalToNumber(sale.loyaltyDiscount)))}</span></div>` : ""}
          ${decimalToNumber(sale.discount) > 0 ? `<div><span>إجمالي الخصم:</span><span>-${escapeHtml(formatCurrency(decimalToNumber(sale.discount)))}</span></div>` : ""}
          <div><span>الضريبة:</span><span>${escapeHtml(formatCurrency(decimalToNumber(sale.taxAmount)))}</span></div>
          <div class="grand"><span>الإجمالي:</span><span>${escapeHtml(formatCurrency(decimalToNumber(sale.total)))}</span></div>
          <div><span>المدفوع:</span><span>${escapeHtml(formatCurrency(decimalToNumber(sale.amountPaid)))}</span></div>
          <div><span>المتبقي:</span><span>${escapeHtml(formatCurrency(decimalToNumber(sale.amountDue)))}</span></div>
        </div>
      </body>
      </html>
    `;

    if (!printHtmlDocument(html)) {
      toast.error("يرجى السماح بالنوافذ المنبثقة للطباعة");
    }
  };

  const handlePrintThermal = async () => {
    if (!sale) return;
    const ok = await printThermalReceipt(
      {
        invoiceNumber: sale.invoiceNumber,
        saleDate: sale.saleDate,
        items: sale.items.map((item) => ({
          nameAr: item.product.nameAr,
          unitNameAr: item.unit?.nameAr,
          quantity: decimalToNumber(item.quantity),
          unitPrice: decimalToNumber(item.unitPrice),
          discount: decimalToNumber(item.discount),
          total: decimalToNumber(item.total),
          isDecimal: Boolean(item.unit?.isDecimal),
        })),
        subtotal: decimalToNumber(sale.subtotal),
        discount: decimalToNumber(sale.discount),
        promotionDiscount: decimalToNumber(sale.promotionDiscount),
        loyaltyDiscount: decimalToNumber(sale.loyaltyDiscount),
        loyaltyPointsEarned: sale.loyaltyPointsEarned || 0,
        loyaltyPointsRedeemed: sale.loyaltyPointsRedeemed || 0,
        taxAmount: decimalToNumber(sale.taxAmount),
        total: decimalToNumber(sale.total),
        customer: sale.customer,
        paymentMethod: sale.paymentMethod,
        amountPaid: decimalToNumber(sale.amountPaid),
        amountDue: decimalToNumber(sale.amountDue),
        change: Math.max(
          0,
          decimalToNumber(sale.amountPaid) - decimalToNumber(sale.total)
        ),
        userFullName: sale.user?.fullName,
      },
      settings
    );
    if (!ok) {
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

  if (!sale) {
    return (
      <div className="space-y-6">
        <div className="bg-card rounded-xl p-8 text-center text-muted-foreground">
          لم يتم العثور على الفاتورة
        </div>
        <div className="flex justify-center">
          <Link
            href="/dashboard/sales"
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
          >
            <ArrowRight className="w-4 h-4" />
            العودة لقائمة المبيعات
          </Link>
        </div>
      </div>
    );
  }

  const status = STATUS_MAP[sale.status] || {
    label: sale.status,
    color: "bg-gray-100 text-gray-700",
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link
            href="/dashboard/sales"
            className="p-2 border rounded-lg hover:bg-muted transition-colors"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              فاتورة {sale.invoiceNumber}
            </h1>
            <p className="text-muted-foreground">
              {formatDateTime(sale.saleDate)}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`px-3 py-1 rounded-full text-sm font-medium ${status.color}`}
          >
            {status.label}
          </span>
          <button
            onClick={handlePrintThermal}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted transition-colors"
          >
            <Receipt className="w-4 h-4" />
            إيصال حراري
          </button>
          <button
            onClick={handlePrint}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
          >
            <Printer className="w-4 h-4" />
            طباعة A4
          </button>
        </div>
      </div>

      {/* Sale Info */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-card rounded-xl p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <User className="w-5 h-5 text-blue-600" />
            </div>
            <h3 className="font-semibold">معلومات العميل</h3>
          </div>
          <div className="space-y-2 text-sm">
            <p>
              <span className="text-muted-foreground">الاسم:</span>{" "}
              {sale.customer?.nameAr || "عميل عام"}
            </p>
            {sale.customer?.phone && (
              <p>
                <span className="text-muted-foreground">الهاتف:</span>{" "}
                {sale.customer.phone}
              </p>
            )}
            {sale.customer?.address && (
              <p>
                <span className="text-muted-foreground">العنوان:</span>{" "}
                {sale.customer.address}
              </p>
            )}
            {sale.warehouse?.nameAr && (
              <p>
                <span className="text-muted-foreground">المخزن:</span>{" "}
                {sale.warehouse.nameAr}
              </p>
            )}
          </div>
        </div>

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
              {PAYMENT_METHODS[sale.paymentMethod] || sale.paymentMethod}
            </p>
            <p>
              <span className="text-muted-foreground">المدفوع:</span>{" "}
              {formatCurrency(decimalToNumber(sale.amountPaid))}
            </p>
            <p>
              <span className="text-muted-foreground">المتبقي:</span>{" "}
              <span
                className={
                  decimalToNumber(sale.amountDue) > 0
                    ? "text-red-600 font-medium"
                    : "text-green-600"
                }
              >
                {formatCurrency(decimalToNumber(sale.amountDue))}
              </span>
            </p>
            {(sale.loyaltyPointsEarned || 0) > 0 && (
              <p className="text-green-700">
                نقاط مكتسبة: +{sale.loyaltyPointsEarned}
              </p>
            )}
            {(sale.loyaltyPointsRedeemed || 0) > 0 && (
              <p className="text-amber-700">
                نقاط مستبدلة: -{sale.loyaltyPointsRedeemed}
              </p>
            )}
          </div>
        </div>

        <div className="bg-card rounded-xl p-6 shadow-sm flex justify-between gap-4">
          <div className="flex-1 space-y-2 text-sm">
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2 bg-purple-100 rounded-lg">
                <Package className="w-5 h-5 text-purple-600" />
              </div>
              <h3 className="font-semibold">الملخص المالي</h3>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">المجموع الفرعي:</span>
              <span>{formatCurrency(decimalToNumber(sale.subtotal))}</span>
            </div>
            {decimalToNumber(sale.promotionDiscount) > 0 && (
              <div className="flex justify-between text-green-700">
                <span>خصم العروض الترويجية:</span>
                <span>
                  -{formatCurrency(decimalToNumber(sale.promotionDiscount))}
                </span>
              </div>
            )}
            {decimalToNumber(sale.loyaltyDiscount) > 0 && (
              <div className="flex justify-between text-amber-700">
                <span>خصم نقاط الولاء:</span>
                <span>
                  -{formatCurrency(decimalToNumber(sale.loyaltyDiscount))}
                </span>
              </div>
            )}
            {decimalToNumber(sale.discount) > 0 && (
              <div className="flex justify-between text-green-600">
                <span>إجمالي الخصم:</span>
                <span>-{formatCurrency(decimalToNumber(sale.discount))}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted-foreground">الضريبة:</span>
              <span>{formatCurrency(decimalToNumber(sale.taxAmount))}</span>
            </div>
            <div className="flex justify-between font-bold text-lg border-t pt-2">
              <span>الإجمالي:</span>
              <span>{formatCurrency(decimalToNumber(sale.total))}</span>
            </div>
          </div>

          {qrDataUrl && (
            <div className="shrink-0 flex flex-col items-center justify-center border-r pr-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrDataUrl}
                alt="رمز QR الضريبي"
                className="w-24 h-24 rounded border bg-white p-1"
              />
              <span className="text-[10px] text-muted-foreground mt-1">
                ZATCA QR
              </span>
            </div>
          )}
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
                  الضريبة
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  الإجمالي
                </th>
              </tr>
            </thead>
            <tbody>
              {sale.items.map((item) => (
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
                  <td className="px-4 py-3 text-sm">
                    {item.unit?.nameAr || "-"}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {decimalToNumber(item.quantity)}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {formatCurrency(decimalToNumber(item.unitPrice))}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {decimalToNumber(item.taxRate)}%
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
      {sale.payments.length > 0 && (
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
                {sale.payments.map((payment) => (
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
      {sale.returns.length > 0 && (
        <div className="bg-card rounded-xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b flex items-center gap-2">
            <Undo2 className="w-4 h-4" />
            <h3 className="font-semibold">المرتجعات</h3>
          </div>
          {sale.returns.map((ret) => (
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

      {sale.notes && (
        <div className="bg-card rounded-xl p-6 shadow-sm">
          <h3 className="font-semibold mb-2">ملاحظات</h3>
          <p className="text-sm text-muted-foreground">{sale.notes}</p>
        </div>
      )}
    </div>
  );
}

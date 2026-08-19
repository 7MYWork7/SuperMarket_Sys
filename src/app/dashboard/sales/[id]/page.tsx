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
  User,
  CreditCard,
  Package,
  Undo2,
} from "lucide-react";
import { formatCurrency, decimalToNumber, formatDateTime } from "@/lib/utils";

interface SaleItem {
  id: string;
  product: {
    id: string;
    name: string;
    nameAr: string;
    sku: string;
    barcode?: string;
  };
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
  } | null;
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
  const router = useRouter();
  const params = useParams();
  const saleId = params.id as string;

  const [sale, setSale] = useState<Sale | null>(null);
  const [isLoading, setIsLoading] = useState(true);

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

  const handlePrint = () => {
    if (!sale) return;

    import("jspdf").then(({ default: jsPDF }) => {
      const doc = new jsPDF({ orientation: "p", unit: "mm", format: "a4" });

      doc.setFont("helvetica");

      doc.setFontSize(18);
      doc.text("Invoice", 105, 15, { align: "center" });
      doc.setFontSize(10);
      doc.text(`Invoice #: ${sale.invoiceNumber}`, 105, 22, { align: "center" });
      doc.text(`Date: ${new Date(sale.saleDate).toLocaleDateString("en-GB")}`, 105, 28, { align: "center" });
      doc.text(`Status: ${sale.status}`, 105, 34, { align: "center" });

      let y = 44;

      if (sale.customer) {
        doc.setFontSize(11);
        doc.text("Customer Info:", 14, y);
        y += 6;
        doc.setFontSize(9);
        doc.text(`Name: ${sale.customer.nameAr}`, 14, y);
        y += 5;
        if (sale.customer.phone) {
          doc.text(`Phone: ${sale.customer.phone}`, 14, y);
          y += 5;
        }
        y += 3;
      }

      doc.setFontSize(11);
      doc.text("Items:", 14, y);
      y += 7;

      doc.setFontSize(8);
      doc.text("Product", 14, y);
      doc.text("Qty", 90, y);
      doc.text("Unit Price", 110, y);
      doc.text("Tax", 140, y);
      doc.text("Total", 165, y);
      y += 2;
      doc.line(14, y, 196, y);
      y += 5;

      sale.items.forEach((item) => {
        doc.text(item.product.nameAr, 14, y);
        doc.text(String(decimalToNumber(item.quantity)), 90, y);
        doc.text(formatCurrency(decimalToNumber(item.unitPrice)), 110, y);
        doc.text(`${decimalToNumber(item.taxRate)}%`, 140, y);
        doc.text(formatCurrency(decimalToNumber(item.total)), 165, y);
        y += 5;

        if (y > 270) {
          doc.addPage();
          y = 15;
        }
      });

      y += 3;
      doc.line(14, y, 196, y);
      y += 7;

      doc.setFontSize(10);
      doc.text(`Subtotal: ${formatCurrency(decimalToNumber(sale.subtotal))}`, 14, y);
      y += 6;
      if (decimalToNumber(sale.discount) > 0) {
        doc.text(`Discount: -${formatCurrency(decimalToNumber(sale.discount))}`, 14, y);
        y += 6;
      }
      doc.text(`Tax: ${formatCurrency(decimalToNumber(sale.taxAmount))}`, 14, y);
      y += 6;
      doc.setFontSize(12);
      doc.text(`Total: ${formatCurrency(decimalToNumber(sale.total))}`, 14, y);
      y += 7;
      doc.text(`Paid: ${formatCurrency(decimalToNumber(sale.amountPaid))}`, 14, y);
      y += 6;
      doc.text(`Due: ${formatCurrency(decimalToNumber(sale.amountDue))}`, 14, y);

      doc.save(`${sale.invoiceNumber}.pdf`);
    }).catch(() => {
      toast.error("فشل في إنشاء ملف الطباعة");
    });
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
          </div>
        </div>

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
              <span>{formatCurrency(decimalToNumber(sale.subtotal))}</span>
            </div>
            {decimalToNumber(sale.discount) > 0 && (
              <div className="flex justify-between text-green-600">
                <span>الخصم:</span>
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
                <th className="px-4 py-3 text-left text-sm font-semibold">
                  المنتج
                </th>
                <th className="px-4 py-3 text-left text-sm font-semibold">
                  الوحدة
                </th>
                <th className="px-4 py-3 text-left text-sm font-semibold">
                  الكمية
                </th>
                <th className="px-4 py-3 text-left text-sm font-semibold">
                  سعر الوحدة
                </th>
                <th className="px-4 py-3 text-left text-sm font-semibold">
                  الضريبة
                </th>
                <th className="px-4 py-3 text-left text-sm font-semibold">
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
                  <td className="px-4 py-3 text-sm">{item.unit.nameAr}</td>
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
                  <th className="px-4 py-3 text-left text-sm font-semibold">
                    التاريخ
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-semibold">
                    طريقة الدفع
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-semibold">
                    المبلغ
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-semibold">
                    المرجع
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-semibold">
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
                      {PAYMENT_METHODS[payment.paymentMethod] || payment.paymentMethod}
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

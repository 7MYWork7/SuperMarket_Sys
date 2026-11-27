import {
  escapeHtml,
  formatCurrency,
  formatDateTime,
  formatNumber,
  printHtmlDocument,
} from "@/lib/utils";
import { generateBarcodeSvg } from "@/lib/barcode-svg";
import { generateZatcaQrDataUrl } from "@/lib/zatca-qr";

export interface ThermalReceiptItem {
  nameAr: string;
  unitNameAr?: string;
  quantity: number;
  unitPrice: number;
  discount?: number;
  promotionDiscount?: number;
  total: number;
  isDecimal?: boolean;
}

export interface ThermalReceiptData {
  invoiceNumber: string;
  saleDate?: Date | string;
  items: ThermalReceiptItem[];
  subtotal: number;
  discount: number;
  promotionDiscount?: number;
  loyaltyDiscount?: number;
  loyaltyPointsEarned?: number;
  loyaltyPointsRedeemed?: number;
  taxAmount: number;
  total: number;
  customer?: {
    nameAr: string;
    phone?: string | null;
    loyaltyPoints?: number;
  } | null;
  paymentMethod: string;
  amountPaid: number;
  amountDue?: number;
  change: number;
  userFullName?: string;
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: "نقدي",
  CARD: "بطاقة",
  BANK_TRANSFER: "تحويل بنكي",
  CREDIT: "آجل",
  MIXED: "مختلط",
};

export async function printThermalReceipt(
  sale: ThermalReceiptData,
  storeSettings: Record<string, string>
): Promise<boolean> {
  const widthMm = storeSettings.receiptPaperWidth === "58" ? "58mm" : "80mm";
  const isNarrow = widthMm === "58mm";
  const storeNameAr = storeSettings.storeNameAr || "سوبر ماركت";
  const logoText = storeSettings.receiptShowLogoText || "";
  const storeAddress = storeSettings.storeAddress || "";
  const storePhone = storeSettings.storePhone || "";
  const vatNumber = storeSettings.storeTaxNumber || "";
  const receiptFooter = storeSettings.receiptFooter || "شكراً لتسوقكم من متجرنا";
  const showQr = storeSettings.enableQrInvoice !== "false";
  const showBarcode = storeSettings.receiptShowBarcode !== "false";
  const autoPrint = storeSettings.receiptAutoPrint !== "false";
  const cashDrawer = storeSettings.cashDrawerCommand === "true";

  const saleTimestamp = sale.saleDate || new Date();

  let qrDataUrl = "";
  if (showQr) {
    try {
      qrDataUrl = await generateZatcaQrDataUrl({
        sellerName: storeNameAr,
        vatNumber,
        timestamp: saleTimestamp,
        total: sale.total,
        vatTotal: sale.taxAmount,
      });
    } catch {
      qrDataUrl = "";
    }
  }

  const barcodeSvg = showBarcode
    ? generateBarcodeSvg(sale.invoiceNumber, {
        height: isNarrow ? 34 : 42,
        showText: true,
        fontSize: 10,
      })
    : "";

  const itemsHtml = sale.items
    .map((item) => {
      const qtyStr = item.isDecimal
        ? formatNumber(item.quantity, 2)
        : formatNumber(item.quantity, 0);
      const unitSuffix = item.unitNameAr ? ` (${item.unitNameAr})` : "";
      const promoLine =
        item.promotionDiscount && item.promotionDiscount > 0
          ? `<div class="promo-tag">عرض ترويجي: -${escapeHtml(formatCurrency(item.promotionDiscount))}</div>`
          : "";
      return `
        <tr>
          <td style="padding:3px 0;text-align:right">
            <div>${escapeHtml(item.nameAr)}${escapeHtml(unitSuffix)}</div>
            ${promoLine}
          </td>
          <td style="padding:3px 2px;text-align:center">${escapeHtml(qtyStr)}</td>
          <td style="padding:3px 2px;text-align:center">${escapeHtml(formatCurrency(item.unitPrice))}</td>
          <td style="padding:3px 0;text-align:left">${escapeHtml(formatCurrency(item.total))}</td>
        </tr>`;
    })
    .join("");

  const html = `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8" />
  <title>إيصال - ${escapeHtml(sale.invoiceNumber)}</title>
  <style>
    @page { size: ${widthMm} auto; margin: 2mm; }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Cairo', 'Segoe UI', Tahoma, Arial, sans-serif;
      width: ${widthMm};
      margin: 0 auto;
      padding: ${isNarrow ? "4mm 3mm" : "6mm 4mm"};
      font-size: ${isNarrow ? "10px" : "12px"};
      color: #000;
      direction: rtl;
    }
    .header { text-align: center; border-bottom: 1.5px dashed #333; padding-bottom: 8px; margin-bottom: 8px; }
    .logo-badge { font-size: 10px; font-weight: 700; margin-bottom: 3px; letter-spacing: 0.5px; }
    .header h1 { font-size: ${isNarrow ? "15px" : "18px"}; margin-bottom: 3px; }
    .header p { font-size: ${isNarrow ? "9px" : "11px"}; color: #333; margin-bottom: 2px; }
    .info { margin-bottom: 8px; font-size: ${isNarrow ? "10px" : "11px"}; }
    .info p { margin-bottom: 2px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
    th { border-top: 1px solid #333; border-bottom: 1px solid #333; padding: 4px 2px; font-size: ${isNarrow ? "9px" : "11px"}; text-align: right; }
    td { font-size: ${isNarrow ? "9.5px" : "11px"}; vertical-align: top; border-bottom: 1px dotted #ddd; }
    .promo-tag { font-size: 9px; color: #166534; }
    .summary { border-top: 1.5px dashed #333; padding-top: 6px; margin-top: 6px; }
    .summary-row { display: flex; justify-content: space-between; margin-bottom: 3px; font-size: ${isNarrow ? "10px" : "11px"}; }
    .summary-row.total { font-weight: bold; font-size: ${isNarrow ? "12px" : "14px"}; border-top: 1px solid #333; border-bottom: 1px solid #333; padding: 4px 0; margin: 4px 0; }
    .loyalty-box { margin-top: 6px; padding: 4px; border: 1px dashed #666; text-align: center; font-size: 10px; }
    .qr-box { text-align: center; margin-top: 8px; }
    .qr-box img { width: ${isNarrow ? "96px" : "120px"}; height: ${isNarrow ? "96px" : "120px"}; display: inline-block; }
    .barcode-box { text-align: center; margin-top: 6px; }
    .barcode-box svg { max-width: 100%; height: auto; }
    .footer { text-align: center; border-top: 1.5px dashed #333; padding-top: 8px; margin-top: 8px; font-size: ${isNarrow ? "9px" : "10px"}; color: #333; }
    .no-print { text-align: center; margin-bottom: 8px; }
    .print-btn { background: #111; color: #fff; border: none; padding: 6px 14px; border-radius: 4px; cursor: pointer; font-family: inherit; }
    @media print {
      body { padding: 1mm; }
      .no-print { display: none; }
    }
  </style>
</head>
<body data-cash-drawer="${cashDrawer ? "enabled" : "disabled"}">
  <div class="no-print">
    <button class="print-btn" onclick="window.print()">طباعة الإيصال</button>
  </div>
  <div class="header">
    ${logoText ? `<div class="logo-badge">${escapeHtml(logoText)}</div>` : ""}
    <h1>${escapeHtml(storeNameAr)}</h1>
    ${storeAddress ? `<p>${escapeHtml(storeAddress)}</p>` : ""}
    ${storePhone ? `<p>هاتف: ${escapeHtml(storePhone)}</p>` : ""}
    ${vatNumber ? `<p>الرقم الضريبي: ${escapeHtml(vatNumber)}</p>` : ""}
  </div>

  <div class="info">
    <p><strong>رقم الفاتورة:</strong> ${escapeHtml(sale.invoiceNumber)}</p>
    <p><strong>التاريخ:</strong> ${escapeHtml(formatDateTime(saleTimestamp))}</p>
    <p><strong>الكاشير:</strong> ${escapeHtml(sale.userFullName || "-")}</p>
    <p><strong>العميل:</strong> ${escapeHtml(sale.customer?.nameAr || "عميل نقدي")}</p>
  </div>

  <table>
    <thead>
      <tr>
        <th style="text-align:right">الصنف</th>
        <th style="text-align:center">الكمية</th>
        <th style="text-align:center">السعر</th>
        <th style="text-align:left">الإجمالي</th>
      </tr>
    </thead>
    <tbody>
      ${itemsHtml}
    </tbody>
  </table>

  <div class="summary">
    <div class="summary-row">
      <span>المجموع الفرعي:</span>
      <span>${escapeHtml(formatCurrency(sale.subtotal))}</span>
    </div>
    ${
      sale.promotionDiscount && sale.promotionDiscount > 0
        ? `<div class="summary-row">
      <span>خصم العروض الترويجية:</span>
      <span>-${escapeHtml(formatCurrency(sale.promotionDiscount))}</span>
    </div>`
        : ""
    }
    ${
      sale.loyaltyDiscount && sale.loyaltyDiscount > 0
        ? `<div class="summary-row">
      <span>خصم نقاط الولاء:</span>
      <span>-${escapeHtml(formatCurrency(sale.loyaltyDiscount))}</span>
    </div>`
        : ""
    }
    ${
      sale.discount > 0
        ? `<div class="summary-row">
      <span>إجمالي الخصم:</span>
      <span>-${escapeHtml(formatCurrency(sale.discount))}</span>
    </div>`
        : ""
    }
    <div class="summary-row">
      <span>الضريبة:</span>
      <span>${escapeHtml(formatCurrency(sale.taxAmount))}</span>
    </div>
    <div class="summary-row total">
      <span>الإجمالي النهائي:</span>
      <span>${escapeHtml(formatCurrency(sale.total))}</span>
    </div>
    <div class="summary-row">
      <span>طريقة الدفع:</span>
      <span>${escapeHtml(PAYMENT_METHOD_LABELS[sale.paymentMethod] || sale.paymentMethod)}</span>
    </div>
    ${
      sale.paymentMethod !== "CREDIT"
        ? `<div class="summary-row">
      <span>المدفوع:</span>
      <span>${escapeHtml(formatCurrency(sale.amountPaid))}</span>
    </div>`
        : ""
    }
    ${
      sale.amountDue && sale.amountDue > 0
        ? `<div class="summary-row">
      <span>المتبقي (آجل):</span>
      <span>${escapeHtml(formatCurrency(sale.amountDue))}</span>
    </div>`
        : ""
    }
    ${
      sale.change > 0
        ? `<div class="summary-row">
      <span>الباقي للعميل:</span>
      <span>${escapeHtml(formatCurrency(sale.change))}</span>
    </div>`
        : ""
    }
  </div>

  ${
    sale.customer &&
    ((sale.loyaltyPointsEarned || 0) > 0 || (sale.loyaltyPointsRedeemed || 0) > 0)
      ? `<div class="loyalty-box">
    ${sale.loyaltyPointsEarned ? `<div>نقاط مكتسبة: +${sale.loyaltyPointsEarned}</div>` : ""}
    ${sale.loyaltyPointsRedeemed ? `<div>نقاط مستبدلة: -${sale.loyaltyPointsRedeemed}</div>` : ""}
  </div>`
      : ""
  }

  ${
    qrDataUrl
      ? `<div class="qr-box">
    <img src="${qrDataUrl}" alt="ZATCA QR" />
  </div>`
      : ""
  }

  ${barcodeSvg ? `<div class="barcode-box">${barcodeSvg}</div>` : ""}

  <div class="footer">
    <p>${escapeHtml(receiptFooter)}</p>
  </div>
  ${
    autoPrint
      ? `<script>window.onload = function() { setTimeout(function() { window.print(); }, 150); }</script>`
      : ""
  }
</body>
</html>`;

  return printHtmlDocument(html);
}

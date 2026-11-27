import type { PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const SETTINGS_DEFAULTS: Record<
  string,
  { value: string; type: string; description: string }
> = {
  storeName: {
    value: "Super Market",
    type: "string",
    description: "اسم المتجر بالإنجليزية",
  },
  storeNameAr: {
    value: "سوبر ماركت",
    type: "string",
    description: "اسم المتجر بالعربية",
  },
  storeAddress: {
    value: "",
    type: "string",
    description: "عنوان المتجر",
  },
  storePhone: {
    value: "",
    type: "string",
    description: "هاتف المتجر",
  },
  storeEmail: {
    value: "",
    type: "string",
    description: "بريد المتجر الإلكتروني",
  },
  storeTaxNumber: {
    value: "",
    type: "string",
    description: "الرقم الضريبي للمتجر",
  },
  taxRate: {
    value: "14",
    type: "number",
    description: "نسبة الضريبة %",
  },
  currency: {
    value: "EGP",
    type: "string",
    description: "العملة",
  },
  currencySymbol: {
    value: "ج.م",
    type: "string",
    description: "رمز العملة",
  },
  receiptFooter: {
    value: "شكراً لتسوقكم من متجرنا",
    type: "string",
    description: "تذييل الإيصال",
  },
  enableQrInvoice: {
    value: "true",
    type: "boolean",
    description: "تفعيل رمز QR الضريبي على الفاتورة",
  },
  receiptPaperWidth: {
    value: "80",
    type: "string",
    description: "عرض ورق الإيصال الحراري (80 أو 58 مم)",
  },
  receiptAutoPrint: {
    value: "true",
    type: "boolean",
    description: "الطباعة التلقائية بعد إتمام البيع",
  },
  receiptShowBarcode: {
    value: "true",
    type: "boolean",
    description: "إظهار باركود رقم الفاتورة في الإيصال",
  },
  receiptShowLogoText: {
    value: "أهلاً بكم",
    type: "string",
    description: "نص ترحيبي أعلى الإيصال",
  },
  cashDrawerCommand: {
    value: "false",
    type: "boolean",
    description: "تهيئة فتح درج النقدية عند الطباعة",
  },
  lowStockThreshold: {
    value: "10",
    type: "number",
    description: "حد التنبيه للمخزون المنخفض",
  },
  enableNotifications: {
    value: "true",
    type: "boolean",
    description: "تفعيل الإشعارات",
  },
  enableLowStockAlerts: {
    value: "true",
    type: "boolean",
    description: "تنبيهات المخزون المنخفض",
  },
  enableExpiryAlerts: {
    value: "true",
    type: "boolean",
    description: "تنبيهات انتهاء الصلاحية",
  },
  expiryAlertDays: {
    value: "30",
    type: "number",
    description: "عدد الأيام للتنبيه قبل انتهاء الصلاحية",
  },
  enableCreditLimitAlerts: {
    value: "true",
    type: "boolean",
    description: "تنبيهات اقتراب أو تجاوز الحد الائتماني للعملاء",
  },
  enableCashDiscrepancyAlerts: {
    value: "true",
    type: "boolean",
    description: "تنبيهات فروقات جرد الصندوق عند الإغلاق",
  },
  enableWeightedBarcodes: {
    value: "true",
    type: "boolean",
    description: "تفعيل قراءة باركود الميزان الإلكتروني",
  },
  weightedBarcodePrefixes: {
    value: "20,21,22,27,28,29",
    type: "string",
    description: "بادئات باركود الميزان الإلكتروني مفصولة بفاصلة",
  },
  weightedBarcodeCodeLength: {
    value: "5",
    type: "number",
    description: "عدد خانات كود الصنف في باركود الميزان",
  },
  weightedBarcodeMode: {
    value: "WEIGHT",
    type: "string",
    description: "طريقة قراءة القيمة في باركود الميزان (WEIGHT أو PRICE)",
  },
  weightedBarcodeDivisor: {
    value: "1000",
    type: "number",
    description: "معامل القسمة لاستخراج الوزن أو السعر من باركود الميزان",
  },
  enableLoyalty: {
    value: "true",
    type: "boolean",
    description: "تفعيل برنامج نقاط الولاء للعملاء",
  },
  loyaltySpendPerPoint: {
    value: "10",
    type: "number",
    description: "مبلغ الشراء المطلوب لاكتساب نقطة ولاء واحدة",
  },
  loyaltyPointValue: {
    value: "0.25",
    type: "number",
    description: "القيمة النقدية لكل نقطة ولاء عند الاستبدال",
  },
  loyaltyMinRedeemPoints: {
    value: "20",
    type: "number",
    description: "الحد الأدنى من النقاط المسموح باستبداله",
  },
  loyaltyMaxRedeemPercent: {
    value: "50",
    type: "number",
    description: "الحد الأقصى لنسبة الخصم بالنقاط من إجمالي الفاتورة",
  },
};

export async function getSystemSettings(
  db: PrismaClient = prisma
): Promise<Record<string, string>> {
  const settings = await db.systemSetting.findMany();
  const result: Record<string, string> = {};

  for (const setting of settings) {
    result[setting.key] = setting.value;
  }

  for (const [key, defaults] of Object.entries(SETTINGS_DEFAULTS)) {
    if (!(key in result)) {
      result[key] = defaults.value;
    }
  }

  return result;
}

export function getNumericSetting(
  settings: Record<string, string>,
  key: string,
  fallback: number
): number {
  const raw = settings[key];
  if (raw === undefined || raw === null || raw === "") return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function getBooleanSetting(
  settings: Record<string, string>,
  key: string,
  fallback: boolean
): boolean {
  const raw = settings[key];
  if (raw === undefined || raw === null || raw === "") return fallback;
  if (raw === "true" || raw === "1") return true;
  if (raw === "false" || raw === "0") return false;
  return fallback;
}

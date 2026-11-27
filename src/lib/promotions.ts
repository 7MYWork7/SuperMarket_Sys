import { roundMoney } from "@/lib/date-utils";

export type PromotionTypeValue =
  | "PERCENTAGE"
  | "FIXED_AMOUNT"
  | "BUY_X_GET_Y"
  | "BUNDLE_PRICE";

export interface PromotionCandidate {
  id: string;
  name: string;
  nameAr: string;
  type: PromotionTypeValue;
  value: number;
  minQuantity: number;
  minPurchase: number;
  maxDiscount: number | null;
  productId: string | null;
  categoryId: string | null;
  startDate: Date | string;
  endDate: Date | string;
  isActive: boolean;
  priority: number;
}

export interface PromotionCartLine {
  key: string;
  productId: string;
  categoryId?: string | null;
  quantity: number;
  unitPrice: number;
}

export interface AppliedLinePromotion {
  lineKey: string;
  promotionId: string;
  promotionNameAr: string;
  type: PromotionTypeValue;
  discount: number;
}

export interface AppliedInvoicePromotion {
  promotionId: string;
  promotionNameAr: string;
  type: PromotionTypeValue;
  discount: number;
}

export interface PromotionEvaluationResult {
  linePromotions: Record<string, AppliedLinePromotion>;
  invoicePromotion: AppliedInvoicePromotion | null;
  lineDiscountTotal: number;
  invoiceDiscount: number;
  totalPromotionDiscount: number;
}

function applyCap(
  rawDiscount: number,
  maxDiscount: number | null,
  lineOrCartLimit: number
): number {
  let d = Math.max(0, rawDiscount);
  if (maxDiscount !== null && maxDiscount > 0) {
    d = Math.min(d, maxDiscount);
  }
  return roundMoney(Math.min(d, Math.max(0, lineOrCartLimit)));
}

function computeLinePromotionDiscount(
  line: PromotionCartLine,
  promo: PromotionCandidate
): number {
  const qty = Number(line.quantity);
  const price = Number(line.unitPrice);
  const gross = roundMoney(qty * price);
  if (qty <= 0 || gross <= 0) return 0;

  const minQty = Number(promo.minQuantity || 1);
  const value = Number(promo.value || 0);

  switch (promo.type) {
    case "PERCENTAGE": {
      if (qty < minQty) return 0;
      const raw = gross * (value / 100);
      return applyCap(raw, promo.maxDiscount, gross);
    }
    case "FIXED_AMOUNT": {
      if (qty < minQty) return 0;
      return applyCap(value, promo.maxDiscount, gross);
    }
    case "BUY_X_GET_Y": {
      const x = minQty > 0 ? minQty : 1;
      const y = value > 0 ? value : 0;
      if (y <= 0 || qty < x + y) return 0;
      const freeQty = Math.floor(qty / (x + y)) * y;
      const raw = freeQty * price;
      return applyCap(raw, promo.maxDiscount, gross);
    }
    case "BUNDLE_PRICE": {
      const x = minQty > 0 ? minQty : 1;
      if (qty < x) return 0;
      const bundles = Math.floor(qty / x);
      const regularCost = x * price;
      const raw = Math.max(0, bundles * (regularCost - value));
      return applyCap(raw, promo.maxDiscount, gross);
    }
    default:
      return 0;
  }
}

function computeInvoicePromotionDiscount(
  cartSubtotalAfterLine: number,
  promo: PromotionCandidate
): number {
  if (cartSubtotalAfterLine <= 0) return 0;
  if (cartSubtotalAfterLine < Number(promo.minPurchase || 0)) return 0;

  const value = Number(promo.value || 0);
  if (promo.type === "PERCENTAGE") {
    return applyCap(
      cartSubtotalAfterLine * (value / 100),
      promo.maxDiscount,
      cartSubtotalAfterLine
    );
  }
  if (promo.type === "FIXED_AMOUNT") {
    return applyCap(value, promo.maxDiscount, cartSubtotalAfterLine);
  }
  return 0;
}

export function evaluatePromotions(
  lines: PromotionCartLine[],
  promotions: PromotionCandidate[],
  now: Date = new Date()
): PromotionEvaluationResult {
  const activePromos = promotions
    .filter((p) => {
      if (!p.isActive) return false;
      const start =
        p.startDate instanceof Date ? p.startDate : new Date(p.startDate);
      const end = p.endDate instanceof Date ? p.endDate : new Date(p.endDate);
      return start <= now && end >= now;
    })
    .sort((a, b) => Number(b.priority || 0) - Number(a.priority || 0));

  const linePromotions: Record<string, AppliedLinePromotion> = {};
  let lineDiscountTotal = 0;
  let cartSubtotalAfterLine = 0;

  for (const line of lines) {
    const gross = roundMoney(line.quantity * line.unitPrice);
    const matching = activePromos.filter((p) => {
      if (p.productId && p.productId === line.productId) return true;
      if (
        !p.productId &&
        p.categoryId &&
        line.categoryId &&
        p.categoryId === line.categoryId
      ) {
        return true;
      }
      return false;
    });

    let best: AppliedLinePromotion | null = null;
    for (const promo of matching) {
      const disc = computeLinePromotionDiscount(line, promo);
      if (disc <= 0) continue;
      if (!best || disc > best.discount) {
        best = {
          lineKey: line.key,
          promotionId: promo.id,
          promotionNameAr: promo.nameAr,
          type: promo.type,
          discount: disc,
        };
      }
    }

    if (best) {
      linePromotions[line.key] = best;
      lineDiscountTotal = roundMoney(lineDiscountTotal + best.discount);
      cartSubtotalAfterLine = roundMoney(
        cartSubtotalAfterLine + Math.max(0, gross - best.discount)
      );
    } else {
      cartSubtotalAfterLine = roundMoney(cartSubtotalAfterLine + gross);
    }
  }

  // Evaluate invoice-wide promotions (no productId and no categoryId)
  const invoiceWidePromos = activePromos.filter(
    (p) => !p.productId && !p.categoryId
  );

  let invoicePromotion: AppliedInvoicePromotion | null = null;
  for (const promo of invoiceWidePromos) {
    const disc = computeInvoicePromotionDiscount(cartSubtotalAfterLine, promo);
    if (disc <= 0) continue;
    if (!invoicePromotion || disc > invoicePromotion.discount) {
      invoicePromotion = {
        promotionId: promo.id,
        promotionNameAr: promo.nameAr,
        type: promo.type,
        discount: disc,
      };
    }
  }

  const invoiceDiscount = invoicePromotion ? invoicePromotion.discount : 0;
  const totalPromotionDiscount = roundMoney(
    lineDiscountTotal + invoiceDiscount
  );

  return {
    linePromotions,
    invoicePromotion,
    lineDiscountTotal,
    invoiceDiscount,
    totalPromotionDiscount,
  };
}

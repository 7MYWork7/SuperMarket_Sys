import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
export {
  exportToExcel,
  exportToPDF,
  escapeHtml,
  printHtmlDocument,
} from "./export-utils";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Convert Decimal-like values to number for TypeScript compatibility
export function decimalToNumber(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (
    typeof value === "object" &&
    "toNumber" in value &&
    typeof (value as { toNumber?: unknown }).toNumber === "function"
  ) {
    const num = (value as { toNumber: () => number }).toNumber();
    return Number.isFinite(num) ? num : 0;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export const CURRENCY_SYMBOLS: Record<string, string> = {
  EGP: "ج.م",
  SAR: "ر.س",
  AED: "د.إ",
  KWD: "د.ك",
  QAR: "ر.ق",
  OMR: "ر.ع",
  BHD: "د.ب",
  JOD: "د.أ",
  USD: "$",
  EUR: "€",
};

let activeCurrencyCode = "EGP";
let activeCurrencySymbol = "ج.م";

export function configureCurrency(currency?: string, symbol?: string): void {
  if (currency && currency.trim()) {
    const code = currency.trim().toUpperCase();
    activeCurrencyCode = code;
    activeCurrencySymbol =
      symbol && symbol.trim()
        ? symbol.trim()
        : CURRENCY_SYMBOLS[code] || code;
  } else if (symbol && symbol.trim()) {
    activeCurrencySymbol = symbol.trim();
  }
}

export function getCurrencyConfig(): { currency: string; symbol: string } {
  return {
    currency: activeCurrencyCode,
    symbol: activeCurrencySymbol,
  };
}

export function formatCurrency(
  amount: number,
  currencyOverride?: string
): string {
  const code = (currencyOverride || activeCurrencyCode || "EGP").toUpperCase();
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat("ar-EG", {
      style: "currency",
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeAmount);
  } catch {
    return `${formatNumber(safeAmount, 2)} ${activeCurrencySymbol}`;
  }
}

export function formatNumber(value: number, decimals: number = 2): string {
  return new Intl.NumberFormat("ar-EG", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatDate(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("ar-EG", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(d);
}

export function formatDateTime(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("ar-EG", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function formatTime(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("ar-EG", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function generateInvoiceNumber(prefix: string = "INV"): string {
  const timestamp = Date.now();
  const random = Math.floor(Math.random() * 1000)
    .toString()
    .padStart(3, "0");
  return `${prefix}-${timestamp}-${random}`;
}

export function calculatePercentage(value: number, total: number): number {
  if (total === 0) return 0;
  return (value / total) * 100;
}

export function calculateDiscount(
  amount: number,
  discountPercent: number
): number {
  return amount * (discountPercent / 100);
}

export function calculateTax(amount: number, taxRate: number): number {
  return amount * (taxRate / 100);
}

export function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeout: NodeJS.Timeout | null = null;

  return function executedFunction(...args: Parameters<T>) {
    const later = () => {
      timeout = null;
      func(...args);
    };

    if (timeout) {
      clearTimeout(timeout);
    }
    timeout = setTimeout(later, wait);
  };
}

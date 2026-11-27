export interface WeightedBarcodeMatch {
  rawBarcode: string;
  prefix: string;
  itemCode: string;
  rawValue: string;
  numericValue: number;
  mode: "WEIGHT" | "PRICE";
  weightKg: number | null;
  totalPrice: number | null;
  isValidCheckDigit: boolean;
}

export function isValidEan13CheckDigit(code: string): boolean {
  if (!/^\d{13}$/.test(code)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = Number(code[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const expected = (10 - (sum % 10)) % 10;
  return expected === Number(code[12]);
}

export function parseWeightedBarcode(
  rawBarcode: string,
  settings: Record<string, string>
): WeightedBarcodeMatch | null {
  if (settings.enableWeightedBarcodes === "false") {
    return null;
  }

  const trimmed = rawBarcode.trim();
  if (!/^\d{12,13}$/.test(trimmed)) {
    return null;
  }

  const prefixes = (settings.weightedBarcodePrefixes || "20,21,22,27,28,29")
    .split(",")
    .map((p) => p.trim())
    .filter((p) => /^\d+$/.test(p));

  const matchedPrefix = prefixes.find((p) => trimmed.startsWith(p));
  if (!matchedPrefix) {
    return null;
  }

  const rawCodeLength = Number(settings.weightedBarcodeCodeLength || 5);
  const codeLength = Number.isFinite(rawCodeLength)
    ? Math.min(8, Math.max(3, Math.round(rawCodeLength)))
    : 5;

  // For 13-digit EAN-13, strip trailing check digit; for 12-digit, use all 12 digits
  const payload = trimmed.length === 13 ? trimmed.slice(0, 12) : trimmed;
  const codeStart = matchedPrefix.length;
  const valueStart = codeStart + codeLength;

  if (valueStart >= payload.length) {
    return null;
  }

  const itemCode = payload.slice(codeStart, valueStart);
  const rawValue = payload.slice(valueStart);
  const rawNumber = Number(rawValue);
  if (!Number.isFinite(rawNumber) || rawNumber <= 0) {
    return null;
  }

  const mode =
    settings.weightedBarcodeMode === "PRICE" ? "PRICE" : "WEIGHT";
  const defaultDivisor = mode === "PRICE" ? 100 : 1000;
  const parsedDivisor = Number(settings.weightedBarcodeDivisor);
  const divisor =
    Number.isFinite(parsedDivisor) && parsedDivisor > 0
      ? parsedDivisor
      : defaultDivisor;

  const numericValue = Number((rawNumber / divisor).toFixed(4));

  return {
    rawBarcode: trimmed,
    prefix: matchedPrefix,
    itemCode,
    rawValue,
    numericValue,
    mode,
    weightKg: mode === "WEIGHT" ? numericValue : null,
    totalPrice: mode === "PRICE" ? numericValue : null,
    isValidCheckDigit:
      trimmed.length === 13 ? isValidEan13CheckDigit(trimmed) : false,
  };
}

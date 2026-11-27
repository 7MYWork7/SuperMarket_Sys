import { escapeHtml } from "@/lib/export-utils";
import { isValidEan13CheckDigit } from "@/lib/weighted-barcode";

// EAN-13 encoding tables
const EAN_L = [
  "0001101",
  "0011001",
  "0010011",
  "0111101",
  "0100011",
  "0110001",
  "0101111",
  "0111011",
  "0110111",
  "0001011",
];

const EAN_G = [
  "0100111",
  "0110011",
  "0011011",
  "0100001",
  "0011101",
  "0111001",
  "0000101",
  "0010001",
  "0001001",
  "0010111",
];

const EAN_R = [
  "1110010",
  "1100110",
  "1101100",
  "1000010",
  "1011100",
  "1001110",
  "1010000",
  "1000100",
  "1001000",
  "1110100",
];

const EAN_PARITY = [
  "LLLLLL",
  "LLGLGG",
  "LLGGLG",
  "LLGGGL",
  "LGLLGG",
  "LGGLLG",
  "LGGGLL",
  "LGLGLG",
  "LGLGGL",
  "LGGLGL",
];

// Code 128 width patterns (values 0..106)
const CODE128_PATTERNS = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312",
  "132212", "221213", "221312", "231212", "112232", "122132", "122231", "113222",
  "123122", "123221", "223211", "221132", "221231", "213212", "223112", "312131",
  "311222", "321122", "321221", "312212", "322112", "322211", "212123", "212321",
  "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121",
  "313121", "211331", "231131", "213113", "213311", "213131", "311123", "311321",
  "331121", "312113", "312311", "332111", "314111", "221411", "431111", "111224",
  "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114",
  "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112",
  "421211", "212141", "214121", "412121", "111143", "111341", "131141", "114113",
  "114311", "411113", "411311", "113141", "114131", "311141", "411131", "211412",
  "211214", "211232", "2331112",
];

function encodeEan13Bits(code: string): string {
  const first = Number(code[0]);
  const parity = EAN_PARITY[first];
  let bits = "101";

  for (let i = 1; i <= 6; i++) {
    const d = Number(code[i]);
    bits += parity[i - 1] === "L" ? EAN_L[d] : EAN_G[d];
  }

  bits += "01010";

  for (let i = 7; i <= 12; i++) {
    const d = Number(code[i]);
    bits += EAN_R[d];
  }

  bits += "101";
  return bits;
}

function encodeCode128BBits(raw: string): string {
  const safe = raw.replace(/[^\x20-\x7E]/g, "") || "0";
  const values: number[] = [104]; // Start Code B
  for (let i = 0; i < safe.length; i++) {
    values.push(safe.charCodeAt(i) - 32);
  }

  let checksum = values[0];
  for (let i = 1; i < values.length; i++) {
    checksum += i * values[i];
  }
  values.push(checksum % 103);
  values.push(106); // Stop

  let bits = "";
  for (const val of values) {
    const pattern = CODE128_PATTERNS[val] || CODE128_PATTERNS[0];
    for (let i = 0; i < pattern.length; i++) {
      const width = Number(pattern[i]);
      const isBar = i % 2 === 0;
      bits += (isBar ? "1" : "0").repeat(width);
    }
  }
  return bits;
}

export interface BarcodeSvgOptions {
  width?: number;
  height?: number;
  showText?: boolean;
  fontSize?: number;
}

/**
 * Generates a crisp, scanner-compatible SVG barcode (EAN-13 when valid 13 digits, otherwise Code 128B).
 */
export function generateBarcodeSvg(
  value: string,
  options: BarcodeSvgOptions = {}
): string {
  const trimmed = String(value || "").trim();
  if (!trimmed) return "";

  const isEan13 = isValidEan13CheckDigit(trimmed);
  const bits = isEan13
    ? encodeEan13Bits(trimmed)
    : encodeCode128BBits(trimmed);

  const quietModules = 8;
  const totalModules = bits.length + quietModules * 2;
  const barHeight = options.height || 48;
  const showText = options.showText !== false;
  const fontSize = options.fontSize || 12;
  const textAreaHeight = showText ? fontSize + 6 : 0;
  const totalHeight = barHeight + textAreaHeight;
  const widthAttr = options.width ? `width="${options.width}"` : `width="100%"`;

  // Merge adjacent "1" bits into single horizontal rect runs inside one SVG path
  let pathData = "";
  let i = 0;
  while (i < bits.length) {
    if (bits[i] === "1") {
      const start = i;
      while (i < bits.length && bits[i] === "1") i++;
      const runWidth = i - start;
      const x = quietModules + start;
      pathData += `M${x} 0h${runWidth}v${barHeight}h-${runWidth}z`;
    } else {
      i++;
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalModules} ${totalHeight}" ${widthAttr} height="${totalHeight}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${escapeHtml(trimmed)}">
  <rect width="${totalModules}" height="${totalHeight}" fill="#ffffff"/>
  <path d="${pathData}" fill="#000000"/>
  ${
    showText
      ? `<text x="${totalModules / 2}" y="${barHeight + fontSize + 1}" text-anchor="middle" font-family="monospace, sans-serif" font-size="${fontSize}" fill="#000000">${escapeHtml(trimmed)}</text>`
      : ""
  }
</svg>`;
}

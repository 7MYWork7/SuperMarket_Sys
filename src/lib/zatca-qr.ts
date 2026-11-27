import QRCode from "qrcode";

export interface ZatcaQrParams {
  sellerName: string;
  vatNumber: string;
  timestamp: string | Date;
  total: number;
  vatTotal: number;
}

function encodeUtf8(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(base64, "base64"));
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function createTlvSegment(tag: number, value: string): Uint8Array {
  const valBytes = encodeUtf8(value);
  const len = Math.min(255, valBytes.length);
  const segment = new Uint8Array(2 + len);
  segment[0] = tag;
  segment[1] = len;
  segment.set(valBytes.subarray(0, len), 2);
  return segment;
}

/**
 * Encodes invoice metadata as ZATCA Phase 1 TLV Base64 string (Tags 1..5).
 */
export function encodeZatcaTlvBase64(params: ZatcaQrParams): string {
  const isoTimestamp =
    params.timestamp instanceof Date
      ? params.timestamp.toISOString()
      : new Date(params.timestamp).toISOString();

  const segments = [
    createTlvSegment(1, params.sellerName.trim() || "Supermarket"),
    createTlvSegment(2, params.vatNumber.trim()),
    createTlvSegment(3, isoTimestamp),
    createTlvSegment(4, Number(params.total || 0).toFixed(2)),
    createTlvSegment(5, Number(params.vatTotal || 0).toFixed(2)),
  ];

  const totalLength = segments.reduce((sum, seg) => sum + seg.length, 0);
  const combined = new Uint8Array(totalLength);
  let offset = 0;
  for (const seg of segments) {
    combined.set(seg, offset);
    offset += seg.length;
  }

  return bytesToBase64(combined);
}

/**
 * Decodes ZATCA Phase 1 TLV Base64 payload back into tag fields.
 */
export function decodeZatcaTlvBase64(base64: string): Record<number, string> {
  const bytes = base64ToBytes(base64);
  const decoder = new TextDecoder("utf-8");
  const result: Record<number, string> = {};
  let offset = 0;

  while (offset + 2 <= bytes.length) {
    const tag = bytes[offset];
    const length = bytes[offset + 1];
    offset += 2;
    if (offset + length > bytes.length) break;
    result[tag] = decoder.decode(bytes.subarray(offset, offset + length));
    offset += length;
  }

  return result;
}

export async function generateZatcaQrSvg(params: ZatcaQrParams): Promise<string> {
  const tlv = encodeZatcaTlvBase64(params);
  return QRCode.toString(tlv, {
    type: "svg",
    margin: 1,
    width: 120,
    errorCorrectionLevel: "M",
  });
}

export async function generateZatcaQrDataUrl(
  params: ZatcaQrParams
): Promise<string> {
  const tlv = encodeZatcaTlvBase64(params);
  return QRCode.toDataURL(tlv, {
    margin: 1,
    width: 150,
    errorCorrectionLevel: "M",
  });
}

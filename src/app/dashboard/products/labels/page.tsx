"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowRight,
  Search,
  Printer,
  Trash2,
  Plus,
  Tags,
} from "lucide-react";
import {
  decimalToNumber,
  escapeHtml,
  formatCurrency,
  printHtmlDocument,
} from "@/lib/utils";
import { generateBarcodeSvg } from "@/lib/barcode-svg";
import { useStoreSettings } from "@/components/providers/settings-provider";

interface LabelProductUnit {
  unitId: string;
  sellingPrice: number;
  barcode?: string | null;
  unit: { id: string; nameAr: string };
}

interface LabelProduct {
  id: string;
  nameAr: string;
  sku: string;
  barcode?: string | null;
  sellingPrice: number;
  unit: { id: string; nameAr: string };
  productUnits?: LabelProductUnit[];
}

interface PrintQueueItem {
  key: string;
  productId: string;
  nameAr: string;
  sku: string;
  barcode: string;
  unitNameAr: string;
  price: number;
  copies: number;
}

const PRESETS = [
  { id: "38x25", label: "ملصق منتج 38×25 مم", wMm: 38, hMm: 25, isShelf: false },
  { id: "50x25", label: "ملصق منتج 50×25 مم", wMm: 50, hMm: 25, isShelf: false },
  { id: "50x30", label: "ملصق منتج 50×30 مم", wMm: 50, hMm: 30, isShelf: false },
  { id: "70x35", label: "بطاقة رف 70×35 مم", wMm: 70, hMm: 35, isShelf: true },
  { id: "90x40", label: "بطاقة رف كبيرة 90×40 مم", wMm: 90, hMm: 40, isShelf: true },
  { id: "a4", label: "ورقة A4 متعددة الملصقات", wMm: 62, hMm: 32, isShelf: false },
];

export default function BarcodeLabelsPage() {
  const { data: session } = useSession();
  const { settings } = useStoreSettings();

  const [searchTerm, setSearchTerm] = useState("");
  const [products, setProducts] = useState<LabelProduct[]>([]);
  const [queue, setQueue] = useState<PrintQueueItem[]>([]);
  const [presetId, setPresetId] = useState("50x30");
  const [showStoreName, setShowStoreName] = useState(true);
  const [showPrice, setShowPrice] = useState(true);
  const [showSku, setShowSku] = useState(true);
  const [showUnit, setShowUnit] = useState(true);

  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ limit: "30" });
      if (searchTerm.trim()) params.set("search", searchTerm.trim());
      fetch(`/api/products?${params.toString()}`)
        .then((r) => (r.ok ? r.json() : { products: [] }))
        .then((data) => setProducts(data.products || []))
        .catch(() => setProducts([]));
    }, 200);
    return () => clearTimeout(timer);
  }, [session, searchTerm]);

  const activePreset = PRESETS.find((p) => p.id === presetId) || PRESETS[2];
  const storeNameAr = settings.storeNameAr || "سوبر ماركت";

  const addToQueue = (
    p: LabelProduct,
    unitOption?: LabelProductUnit
  ) => {
    const unitNameAr = unitOption ? unitOption.unit.nameAr : p.unit.nameAr;
    const price = unitOption
      ? decimalToNumber(unitOption.sellingPrice)
      : decimalToNumber(p.sellingPrice);
    const barcodeValue =
      (unitOption?.barcode || p.barcode || p.sku).trim();
    const key = `${p.id}:${unitOption?.unitId || p.unit.id}`;

    setQueue((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) {
        return prev.map((i) =>
          i.key === key ? { ...i, copies: i.copies + 1 } : i
        );
      }
      return [
        ...prev,
        {
          key,
          productId: p.id,
          nameAr: p.nameAr,
          sku: p.sku,
          barcode: barcodeValue,
          unitNameAr,
          price,
          copies: 1,
        },
      ];
    });
  };

  const renderLabelInnerHtml = (item: PrintQueueItem) => {
    const svg = generateBarcodeSvg(item.barcode, {
      height: activePreset.isShelf ? 36 : 32,
      showText: true,
      fontSize: 10,
    });

    if (activePreset.isShelf) {
      return `
        <div class="label shelf">
          <div class="top-row">
            ${showStoreName ? `<span class="store">${escapeHtml(storeNameAr)}</span>` : "<span></span>"}
            ${showSku ? `<span class="sku">${escapeHtml(item.sku)}</span>` : ""}
          </div>
          <div class="title">${escapeHtml(item.nameAr)}${showUnit ? ` (${escapeHtml(item.unitNameAr)})` : ""}</div>
          <div class="bottom-row">
            <div class="barcode">${svg}</div>
            ${showPrice ? `<div class="price">${escapeHtml(formatCurrency(item.price))}</div>` : ""}
          </div>
        </div>`;
    }

    return `
      <div class="label sticker">
        ${showStoreName ? `<div class="store">${escapeHtml(storeNameAr)}</div>` : ""}
        <div class="title">${escapeHtml(item.nameAr)}${showUnit ? ` - ${escapeHtml(item.unitNameAr)}` : ""}</div>
        <div class="barcode">${svg}</div>
        <div class="meta-row">
          ${showSku ? `<span class="sku">${escapeHtml(item.sku)}</span>` : "<span></span>"}
          ${showPrice ? `<span class="price">${escapeHtml(formatCurrency(item.price))}</span>` : ""}
        </div>
      </div>`;
  };

  const handlePrint = () => {
    if (queue.length === 0) {
      toast.error("أضف منتجاً واحداً على الأقل للطباعة");
      return;
    }

    const expandedHtml = queue
      .flatMap((item) =>
        Array.from({ length: Math.max(1, item.copies) }, () =>
          renderLabelInnerHtml(item)
        )
      )
      .join("");

    const isA4 = activePreset.id === "a4";
    const pageRule = isA4
      ? "@page { size: A4 portrait; margin: 8mm; }"
      : `@page { size: ${activePreset.wMm}mm ${activePreset.hMm}mm; margin: 0; }`;

    const html = `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8" />
  <title>طباعة ملصقات الباركود</title>
  <style>
    ${pageRule}
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Cairo', Tahoma, Arial, sans-serif; direction: rtl; background: #fff; color: #000; }
    .container {
      ${
        isA4
          ? "display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; width: 100%;"
          : "display: block;"
      }
    }
    .label {
      width: ${isA4 ? "100%" : `${activePreset.wMm}mm`};
      height: ${isA4 ? `${activePreset.hMm}mm` : `${activePreset.hMm}mm`};
      padding: ${activePreset.isShelf ? "2.5mm 3mm" : "1.5mm 2mm"};
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      border: ${isA4 ? "1px dashed #ccc" : "none"};
      overflow: hidden;
      page-break-inside: avoid;
      ${isA4 ? "" : "page-break-after: always;"}
    }
    .store { font-size: 7pt; font-weight: 600; color: #333; text-align: center; }
    .title { font-size: ${activePreset.isShelf ? "9.5pt" : "8pt"}; font-weight: 700; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .barcode svg { width: 100%; max-height: ${activePreset.isShelf ? "14mm" : "11mm"}; display: block; margin: 0 auto; }
    .meta-row, .top-row { display: flex; justify-content: space-between; align-items: center; font-size: 7pt; }
    .bottom-row { display: flex; align-items: center; justify-content: space-between; gap: 2mm; }
    .bottom-row .barcode { flex: 1; }
    .price { font-weight: 800; font-size: ${activePreset.isShelf ? "11pt" : "8.5pt"}; white-space: nowrap; }
    .sku { font-family: monospace; font-size: 6.5pt; color: #444; }
  </style>
</head>
<body>
  <div class="container">${expandedHtml}</div>
  <script>window.onload = function() { window.print(); }</script>
</body>
</html>`;

    if (!printHtmlDocument(html)) {
      toast.error("يرجى السماح بالنوافذ المنبثقة للطباعة");
    }
  };

  const totalLabelsCount = queue.reduce((s, i) => s + Math.max(1, i.copies), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link
            href="/dashboard/products"
            className="p-2 border rounded-lg hover:bg-muted"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              طباعة ملصقات الباركود والرفوف
            </h1>
            <p className="text-muted-foreground">
              تجهيز وطباعة ملصقات الأسعار والباركود للمنتجات والأرفف
            </p>
          </div>
        </div>
        <button
          onClick={handlePrint}
          disabled={queue.length === 0}
          className="flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50"
        >
          <Printer className="w-4 h-4" />
          طباعة ({totalLabelsCount} ملصق)
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Product picker */}
        <div className="bg-card rounded-xl p-5 shadow-sm space-y-4">
          <h2 className="font-semibold flex items-center gap-2">
            <Tags className="w-4 h-4 text-primary" />
            اختيار المنتجات
          </h2>
          <div className="relative">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ابحث بالاسم أو الكود أو الباركود..."
              className="w-full pr-10 pl-3 py-2 border rounded-lg text-sm"
            />
          </div>

          <div className="max-h-96 overflow-y-auto divide-y">
            {products.map((p) => (
              <div key={p.id} className="py-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium">{p.nameAr}</p>
                    <p className="text-xs text-muted-foreground">
                      {p.barcode || p.sku} •{" "}
                      {formatCurrency(decimalToNumber(p.sellingPrice))}
                    </p>
                  </div>
                  <button
                    onClick={() => addToQueue(p)}
                    className="flex items-center gap-1 px-2.5 py-1 bg-primary/10 text-primary hover:bg-primary/20 rounded text-xs font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {p.unit.nameAr}
                  </button>
                </div>
                {p.productUnits && p.productUnits.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pr-2">
                    {p.productUnits.map((pu) => (
                      <button
                        key={pu.unitId}
                        onClick={() => addToQueue(p, pu)}
                        className="px-2 py-0.5 border rounded text-xs hover:bg-muted"
                      >
                        + {pu.unit.nameAr} (
                        {formatCurrency(decimalToNumber(pu.sellingPrice))})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Settings & Queue + Live Preview */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-card rounded-xl p-5 shadow-sm space-y-4">
            <h2 className="font-semibold">إعدادات الملصق</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">
                  مقاس ونوع الملصق
                </label>
                <select
                  value={presetId}
                  onChange={(e) => setPresetId(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                >
                  {PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-4 pt-6 text-sm">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={showStoreName}
                    onChange={(e) => setShowStoreName(e.target.checked)}
                  />
                  اسم المتجر
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={showPrice}
                    onChange={(e) => setShowPrice(e.target.checked)}
                  />
                  السعر
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={showSku}
                    onChange={(e) => setShowSku(e.target.checked)}
                  />
                  SKU
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={showUnit}
                    onChange={(e) => setShowUnit(e.target.checked)}
                  />
                  الوحدة
                </label>
              </div>
            </div>
          </div>

          <div className="bg-card rounded-xl p-5 shadow-sm space-y-4">
            <h2 className="font-semibold">قائمة الطباعة والمعاينة</h2>
            {queue.length === 0 ? (
              <p className="text-center py-8 text-muted-foreground text-sm">
                اختر منتجات من القائمة على اليمين لإضافتها للطباعة
              </p>
            ) : (
              <>
                <div className="overflow-x-auto border rounded-lg">
                  <table className="w-full text-sm">
                    <thead className="bg-muted">
                      <tr>
                        <th className="px-3 py-2 text-right font-semibold">
                          المنتج
                        </th>
                        <th className="px-3 py-2 text-right font-semibold">
                          الباركود
                        </th>
                        <th className="px-3 py-2 text-right font-semibold">
                          السعر
                        </th>
                        <th className="px-3 py-2 text-right font-semibold">
                          النسخ
                        </th>
                        <th className="px-3 py-2 text-right font-semibold"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {queue.map((item) => (
                        <tr key={item.key} className="border-t">
                          <td className="px-3 py-2">
                            {item.nameAr} ({item.unitNameAr})
                          </td>
                          <td className="px-3 py-2 font-mono text-xs">
                            {item.barcode}
                          </td>
                          <td className="px-3 py-2">
                            {formatCurrency(item.price)}
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              min="1"
                              max="200"
                              value={item.copies}
                              onChange={(e) =>
                                setQueue((prev) =>
                                  prev.map((q) =>
                                    q.key === item.key
                                      ? {
                                          ...q,
                                          copies: Math.max(
                                            1,
                                            parseInt(e.target.value, 10) || 1
                                          ),
                                        }
                                      : q
                                  )
                                )
                              }
                              className="w-20 px-2 py-1 border rounded text-sm"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <button
                              onClick={() =>
                                setQueue((prev) =>
                                  prev.filter((q) => q.key !== item.key)
                                )
                              }
                              className="p-1.5 text-red-500 hover:bg-red-50 rounded"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Live visual preview */}
                <div>
                  <p className="text-xs text-muted-foreground mb-2">
                    معاينة شكل الملصق:
                  </p>
                  <div className="flex flex-wrap gap-3 bg-muted/30 p-4 rounded-lg border">
                    {queue.slice(0, 6).map((item) => (
                      <div
                        key={item.key}
                        className="bg-white text-black border border-gray-300 rounded p-2 flex flex-col justify-between shadow-sm"
                        style={{
                          width: `${Math.max(150, activePreset.wMm * 3)}px`,
                          minHeight: `${Math.max(85, activePreset.hMm * 2.8)}px`,
                        }}
                      >
                        {showStoreName && (
                          <p className="text-[10px] text-center text-gray-600 font-semibold">
                            {storeNameAr}
                          </p>
                        )}
                        <p className="text-xs font-bold text-center truncate">
                          {item.nameAr}
                          {showUnit ? ` (${item.unitNameAr})` : ""}
                        </p>
                        <div
                          className="my-1"
                          dangerouslySetInnerHTML={{
                            __html: generateBarcodeSvg(item.barcode, {
                              height: 30,
                              showText: true,
                              fontSize: 10,
                            }),
                          }}
                        />
                        <div className="flex justify-between items-center text-[10px]">
                          {showSku ? (
                            <span className="font-mono text-gray-500">
                              {item.sku}
                            </span>
                          ) : (
                            <span />
                          )}
                          {showPrice && (
                            <span className="font-bold text-xs">
                              {formatCurrency(item.price)}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

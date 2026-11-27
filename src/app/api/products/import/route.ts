import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, sanitizeAuditData } from "@/lib/rbac";
import { roundMoney, roundQty } from "@/lib/date-utils";

interface ParsedRow {
  rowNumber: number;
  sku: string;
  nameAr: string;
  name: string;
  barcode: string | null;
  categoryName: string;
  brandName: string | null;
  unitName: string;
  costPrice: number;
  sellingPrice: number;
  minPrice: number | null;
  taxRate: number;
  reorderLevel: number;
  initialStock: number;
  trackExpiry: boolean;
}

interface PreviewRowResult {
  rowNumber: number;
  sku: string;
  nameAr: string;
  barcode: string | null;
  categoryName: string;
  unitName: string;
  costPrice: number;
  sellingPrice: number;
  initialStock: number;
  status: "new" | "update" | "error";
  errors: string[];
  parsed: ParsedRow;
}

const HEADER_ALIASES: Record<string, keyof ParsedRow> = {
  sku: "sku",
  "رمز المنتج": "sku",
  "الكود": "sku",
  namear: "nameAr",
  "الاسم العربي": "nameAr",
  "اسم المنتج": "nameAr",
  "الاسم": "nameAr",
  name: "name",
  "الاسم الإنجليزي": "name",
  barcode: "barcode",
  "الباركود": "barcode",
  category: "categoryName",
  categoryname: "categoryName",
  "الفئة": "categoryName",
  "التصنيف": "categoryName",
  brand: "brandName",
  brandname: "brandName",
  "العلامة التجارية": "brandName",
  unit: "unitName",
  unitname: "unitName",
  "الوحدة": "unitName",
  "وحدة القياس": "unitName",
  costprice: "costPrice",
  cost: "costPrice",
  "سعر التكلفة": "costPrice",
  "التكلفة": "costPrice",
  sellingprice: "sellingPrice",
  price: "sellingPrice",
  "سعر البيع": "sellingPrice",
  minprice: "minPrice",
  "الحد الأدنى للسعر": "minPrice",
  taxrate: "taxRate",
  tax: "taxRate",
  "نسبة الضريبة": "taxRate",
  "الضريبة": "taxRate",
  reorderlevel: "reorderLevel",
  "حد إعادة الطلب": "reorderLevel",
  initialstock: "initialStock",
  stock: "initialStock",
  quantity: "initialStock",
  "الرصيد الافتتاحي": "initialStock",
  "الكمية": "initialStock",
  trackexpiry: "trackExpiry",
  "تتبع الصلاحية": "trackExpiry",
};

function parseBooleanValue(raw: string): boolean {
  const norm = raw.trim().toLowerCase();
  return ["true", "1", "yes", "y", "نعم", "صح"].includes(norm);
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

async function parseSpreadsheetBuffer(
  buffer: Buffer,
  fileName: string
): Promise<Array<{ rowNumber: number; data: Record<string, string> }>> {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".csv")) {
    const text = buffer.toString("utf8").replace(/^\uFEFF/, "");
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length < 2) return [];

    const headers = parseCsvLine(lines[0]);
    const rows: Array<{ rowNumber: number; data: Record<string, string> }> = [];

    for (let idx = 1; idx < lines.length; idx++) {
      const cells = parseCsvLine(lines[idx]);
      const data: Record<string, string> = {};
      let nonEmpty = false;
      headers.forEach((h, colIdx) => {
        const val = (cells[colIdx] ?? "").trim();
        if (val) nonEmpty = true;
        if (h) data[h] = val;
      });
      if (nonEmpty) {
        rows.push({ rowNumber: idx + 1, data });
      }
    }
    return rows;
  }

  const ExcelJSModule = await import("exceljs");
  const WorkbookCtor =
    ExcelJSModule.Workbook ?? ExcelJSModule.default?.Workbook;
  if (!WorkbookCtor) {
    throw new Error("ExcelJS unavailable");
  }

  const workbook = new WorkbookCtor();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  const worksheet = workbook.worksheets[0];
  if (!worksheet) return [];

  const headerRow = worksheet.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    headers[colNumber] = String(cell.text ?? cell.value ?? "").trim();
  });

  const rows: Array<{ rowNumber: number; data: Record<string, string> }> = [];
  worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const data: Record<string, string> = {};
    let nonEmpty = false;
    headers.forEach((h, colNumber) => {
      if (!h) return;
      const cell = row.getCell(colNumber);
      const rawVal = cell.text ?? (cell.value !== null && cell.value !== undefined ? String(cell.value) : "");
      const val = String(rawVal).trim();
      if (val) nonEmpty = true;
      data[h] = val;
    });
    if (nonEmpty) {
      rows.push({ rowNumber, data });
    }
  });

  return rows;
}

function normalizeRowData(
  raw: Record<string, string>,
  rowNumber: number
): { parsed: ParsedRow; parseErrors: string[] } {
  const mapped: Record<string, string> = {};
  for (const [header, val] of Object.entries(raw)) {
    const cleanHeader = header.trim().replace(/\s+/g, " ");
    const lowerKey = cleanHeader.toLowerCase().replace(/\s+/g, "");
    const target =
      HEADER_ALIASES[cleanHeader] ||
      HEADER_ALIASES[lowerKey] ||
      HEADER_ALIASES[cleanHeader.toLowerCase()];
    if (target) {
      mapped[target] = val;
    }
  }

  const parseErrors: string[] = [];
  const sku = (mapped.sku || "").trim();
  const nameAr = (mapped.nameAr || "").trim();
  const name = (mapped.name || nameAr).trim();
  const barcode = (mapped.barcode || "").trim() || null;
  const categoryName = (mapped.categoryName || "").trim();
  const brandName = (mapped.brandName || "").trim() || null;
  const unitName = (mapped.unitName || "").trim();

  if (!sku) parseErrors.push("رمز المنتج (SKU) مطلوب");
  if (!nameAr) parseErrors.push("الاسم العربي مطلوب");
  if (!categoryName) parseErrors.push("الفئة مطلوبة");
  if (!unitName) parseErrors.push("الوحدة مطلوبة");

  const costPrice = Number(mapped.costPrice || "0");
  const sellingPrice = Number(mapped.sellingPrice || "0");
  const minPriceRaw = (mapped.minPrice || "").trim();
  const minPrice = minPriceRaw ? Number(minPriceRaw) : null;
  const taxRate = Number(mapped.taxRate || "0");
  const reorderLevel = Number(mapped.reorderLevel || "0");
  const initialStock = Number(mapped.initialStock || "0");
  const trackExpiry = parseBooleanValue(mapped.trackExpiry || "");

  if (!Number.isFinite(costPrice) || costPrice < 0) {
    parseErrors.push("سعر التكلفة غير صالح");
  }
  if (!Number.isFinite(sellingPrice) || sellingPrice < 0) {
    parseErrors.push("سعر البيع غير صالح");
  }
  if (minPrice !== null && (!Number.isFinite(minPrice) || minPrice < 0)) {
    parseErrors.push("الحد الأدنى للسعر غير صالح");
  }
  if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) {
    parseErrors.push("نسبة الضريبة غير صالحة");
  }
  if (!Number.isFinite(reorderLevel) || reorderLevel < 0) {
    parseErrors.push("حد إعادة الطلب غير صالح");
  }
  if (!Number.isFinite(initialStock) || initialStock < 0) {
    parseErrors.push("الرصيد الافتتاحي غير صالح");
  }

  return {
    parsed: {
      rowNumber,
      sku,
      nameAr,
      name,
      barcode,
      categoryName,
      brandName,
      unitName,
      costPrice: Number.isFinite(costPrice) ? roundMoney(costPrice) : 0,
      sellingPrice: Number.isFinite(sellingPrice) ? roundMoney(sellingPrice) : 0,
      minPrice:
        minPrice !== null && Number.isFinite(minPrice)
          ? roundMoney(minPrice)
          : null,
      taxRate: Number.isFinite(taxRate) ? taxRate : 0,
      reorderLevel: Number.isFinite(reorderLevel)
        ? Math.max(0, Math.round(reorderLevel))
        : 0,
      initialStock: Number.isFinite(initialStock) ? roundQty(initialStock) : 0,
      trackExpiry,
    },
    parseErrors,
  };
}

export async function GET() {
  try {
    const { error } = await requirePermission("products", "read");
    if (error) return error;

    const ExcelJSModule = await import("exceljs");
    const WorkbookCtor =
      ExcelJSModule.Workbook ?? ExcelJSModule.default?.Workbook;
    if (!WorkbookCtor) {
      throw new Error("ExcelJS unavailable");
    }

    const workbook = new WorkbookCtor();
    const sheet = workbook.addWorksheet("المنتجات", {
      views: [{ rightToLeft: true }],
    });

    sheet.columns = [
      { header: "رمز المنتج", key: "sku", width: 18 },
      { header: "الاسم العربي", key: "nameAr", width: 24 },
      { header: "الاسم الإنجليزي", key: "name", width: 22 },
      { header: "الباركود", key: "barcode", width: 18 },
      { header: "الفئة", key: "category", width: 18 },
      { header: "العلامة التجارية", key: "brand", width: 18 },
      { header: "الوحدة", key: "unit", width: 14 },
      { header: "سعر التكلفة", key: "costPrice", width: 14 },
      { header: "سعر البيع", key: "sellingPrice", width: 14 },
      { header: "الحد الأدنى للسعر", key: "minPrice", width: 16 },
      { header: "نسبة الضريبة", key: "taxRate", width: 14 },
      { header: "حد إعادة الطلب", key: "reorderLevel", width: 16 },
      { header: "الرصيد الافتتاحي", key: "initialStock", width: 16 },
      { header: "تتبع الصلاحية", key: "trackExpiry", width: 14 },
    ];
    sheet.getRow(1).font = { bold: true };

    sheet.addRow({
      sku: "IMP-001",
      nameAr: "زبادي طبيعي 170 جم",
      name: "Plain Yogurt 170g",
      barcode: "6221112223334",
      category: "ألبان",
      brand: "جهينة",
      unit: "قطعة",
      costPrice: 8,
      sellingPrice: 12,
      minPrice: 10,
      taxRate: 14,
      reorderLevel: 20,
      initialStock: 50,
      trackExpiry: "نعم",
    });

    const guide = workbook.addWorksheet("التعليمات", {
      views: [{ rightToLeft: true }],
    });
    guide.columns = [
      { header: "العمود", key: "col", width: 22 },
      { header: "الوصف", key: "desc", width: 60 },
    ];
    guide.getRow(1).font = { bold: true };
    guide.addRows([
      { col: "رمز المنتج (SKU)", desc: "إلزامي وفريد لكل صنف" },
      { col: "الاسم العربي", desc: "إلزامي — يظهر في نقطة البيع والفواتير" },
      { col: "الفئة والوحدة", desc: "يجب أن تطابق اسماً موجوداً أو فعّل خيار الإنشاء التلقائي" },
      { col: "الرصيد الافتتاحي", desc: "اختياري — يُضاف للمستودع المختار عند إنشاء الصنف" },
      { col: "تتبع الصلاحية", desc: "اكتب نعم أو لا" },
    ]);

    const buffer = await workbook.xlsx.writeBuffer();
    return new NextResponse(Buffer.from(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition":
          'attachment; filename="products-import-template.xlsx"',
      },
    });
  } catch (error) {
    console.error("Error generating import template:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء قالب الاستيراد" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, error } = await requirePermission("products", "create");
    if (error) return error;

    const formData = await request.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "يرجى إرفاق ملف Excel أو CSV" },
        { status: 400 }
      );
    }

    const action = String(formData.get("action") || "preview");
    const warehouseIdParam = String(formData.get("warehouseId") || "").trim();
    const updateExisting = String(formData.get("updateExisting")) === "true";
    const autoCreateMissing =
      String(formData.get("autoCreateMissing")) === "true";

    const arrayBuf = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    const rawRows = await parseSpreadsheetBuffer(buffer, file.name);

    if (rawRows.length === 0) {
      return NextResponse.json(
        { error: "الملف فارغ أو لا يحتوي على صفوف بيانات" },
        { status: 400 }
      );
    }

    const [categories, brands, units, existingProducts, extraBarcodes, unitBarcodes] =
      await Promise.all([
        prisma.category.findMany({ select: { id: true, name: true, nameAr: true } }),
        prisma.brand.findMany({ select: { id: true, name: true, nameAr: true } }),
        prisma.unit.findMany({ select: { id: true, name: true, nameAr: true } }),
        prisma.product.findMany({
          select: { id: true, sku: true, barcode: true },
        }),
        prisma.productBarcode.findMany({
          select: { barcode: true, productId: true },
        }),
        prisma.productUnit.findMany({
          select: { barcode: true, productId: true },
        }),
      ]);

    const categoryMap = new Map<string, string>();
    for (const c of categories) {
      categoryMap.set(c.nameAr.trim().toLowerCase(), c.id);
      categoryMap.set(c.name.trim().toLowerCase(), c.id);
    }

    const brandMap = new Map<string, string>();
    for (const b of brands) {
      brandMap.set(b.nameAr.trim().toLowerCase(), b.id);
      brandMap.set(b.name.trim().toLowerCase(), b.id);
    }

    const unitMap = new Map<string, string>();
    for (const u of units) {
      unitMap.set(u.nameAr.trim().toLowerCase(), u.id);
      unitMap.set(u.name.trim().toLowerCase(), u.id);
    }

    const existingBySku = new Map(
      existingProducts.map((p) => [p.sku.trim().toLowerCase(), p])
    );
    const barcodeOwnerMap = new Map<string, string>();
    for (const p of existingProducts) {
      if (p.barcode) barcodeOwnerMap.set(p.barcode, p.id);
    }
    for (const b of extraBarcodes) {
      barcodeOwnerMap.set(b.barcode, b.productId);
    }
    for (const pu of unitBarcodes) {
      if (pu.barcode) barcodeOwnerMap.set(pu.barcode, pu.productId);
    }

    const seenSkusInFile = new Set<string>();
    const seenBarcodesInFile = new Set<string>();
    const evaluatedRows: PreviewRowResult[] = [];

    for (const rawRow of rawRows) {
      const { parsed, parseErrors } = normalizeRowData(
        rawRow.data,
        rawRow.rowNumber
      );
      const errors = [...parseErrors];

      const skuKey = parsed.sku.toLowerCase();
      if (parsed.sku) {
        if (seenSkusInFile.has(skuKey)) {
          errors.push("رمز المنتج (SKU) مكرر داخل الملف");
        } else {
          seenSkusInFile.add(skuKey);
        }
      }

      const existingMatch = parsed.sku ? existingBySku.get(skuKey) : undefined;
      if (existingMatch && !updateExisting) {
        errors.push("المنتج موجود مسبقاً (فعّل خيار التحديث للاستبدال)");
      }

      if (parsed.barcode) {
        if (seenBarcodesInFile.has(parsed.barcode)) {
          errors.push("الباركود مكرر داخل الملف");
        } else {
          seenBarcodesInFile.add(parsed.barcode);
        }

        const ownerId = barcodeOwnerMap.get(parsed.barcode);
        if (ownerId && (!existingMatch || ownerId !== existingMatch.id)) {
          errors.push("الباركود مستخدم لمنتج آخر في النظام");
        }
      }

      if (
        parsed.categoryName &&
        !autoCreateMissing &&
        !categoryMap.has(parsed.categoryName.toLowerCase())
      ) {
        errors.push(`الفئة غير موجودة: ${parsed.categoryName}`);
      }

      if (
        parsed.unitName &&
        !autoCreateMissing &&
        !unitMap.has(parsed.unitName.toLowerCase())
      ) {
        errors.push(`الوحدة غير موجودة: ${parsed.unitName}`);
      }

      const status: "new" | "update" | "error" =
        errors.length > 0 ? "error" : existingMatch ? "update" : "new";

      evaluatedRows.push({
        rowNumber: parsed.rowNumber,
        sku: parsed.sku,
        nameAr: parsed.nameAr,
        barcode: parsed.barcode,
        categoryName: parsed.categoryName,
        unitName: parsed.unitName,
        costPrice: parsed.costPrice,
        sellingPrice: parsed.sellingPrice,
        initialStock: parsed.initialStock,
        status,
        errors,
        parsed,
      });
    }

    const summary = {
      total: evaluatedRows.length,
      validNew: evaluatedRows.filter((r) => r.status === "new").length,
      validUpdate: evaluatedRows.filter((r) => r.status === "update").length,
      errors: evaluatedRows.filter((r) => r.status === "error").length,
    };

    if (action !== "commit") {
      return NextResponse.json({
        mode: "preview",
        summary,
        rows: evaluatedRows.map(({ parsed: _p, ...rest }) => rest),
      });
    }

    const validRows = evaluatedRows.filter((r) => r.status !== "error");
    if (validRows.length === 0) {
      return NextResponse.json(
        { error: "لا توجد صفوف صالحة للاستيراد", summary, rows: evaluatedRows },
        { status: 400 }
      );
    }

    // Resolve target warehouse
    let targetWarehouse = warehouseIdParam
      ? await prisma.warehouse.findUnique({ where: { id: warehouseIdParam } })
      : await prisma.warehouse.findFirst({
          where: { isDefault: true, isActive: true },
        });
    if (!targetWarehouse) {
      targetWarehouse = await prisma.warehouse.findFirst({
        where: { isActive: true },
      });
    }

    const commitResult = await prisma.$transaction(async (tx) => {
      let createdCount = 0;
      let updatedCount = 0;

      for (const item of validRows) {
        const p = item.parsed;
        let categoryId = categoryMap.get(p.categoryName.toLowerCase());
        if (!categoryId && autoCreateMissing) {
          const createdCat = await tx.category.create({
            data: {
              name: p.categoryName,
              nameAr: p.categoryName,
              isActive: true,
            },
          });
          categoryId = createdCat.id;
          categoryMap.set(p.categoryName.toLowerCase(), categoryId);
        }

        let unitId = unitMap.get(p.unitName.toLowerCase());
        if (!unitId && autoCreateMissing) {
          const createdUnit = await tx.unit.create({
            data: {
              name: p.unitName,
              nameAr: p.unitName,
              abbreviation: p.unitName.slice(0, 6),
              abbreviationAr: p.unitName.slice(0, 6),
              conversionRate: 1,
              isActive: true,
            },
          });
          unitId = createdUnit.id;
          unitMap.set(p.unitName.toLowerCase(), unitId);
        }

        let brandId: string | null = null;
        if (p.brandName) {
          brandId = brandMap.get(p.brandName.toLowerCase()) || null;
          if (!brandId && autoCreateMissing) {
            const createdBrand = await tx.brand.create({
              data: {
                name: p.brandName,
                nameAr: p.brandName,
                isActive: true,
              },
            });
            brandId = createdBrand.id;
            brandMap.set(p.brandName.toLowerCase(), brandId);
          }
        }

        if (!categoryId || !unitId) {
          continue;
        }

        const existingMatch = existingBySku.get(p.sku.toLowerCase());
        let productId: string;

        if (existingMatch) {
          const updated = await tx.product.update({
            where: { id: existingMatch.id },
            data: {
              name: p.name,
              nameAr: p.nameAr,
              barcode: p.barcode,
              categoryId,
              brandId,
              unitId,
              costPrice: p.costPrice,
              sellingPrice: p.sellingPrice,
              minPrice: p.minPrice,
              taxRate: p.taxRate,
              reorderLevel: p.reorderLevel,
              trackExpiry: p.trackExpiry,
            },
          });
          productId = updated.id;
          updatedCount++;
        } else {
          const created = await tx.product.create({
            data: {
              sku: p.sku,
              name: p.name,
              nameAr: p.nameAr,
              barcode: p.barcode,
              categoryId,
              brandId,
              unitId,
              costPrice: p.costPrice,
              sellingPrice: p.sellingPrice,
              minPrice: p.minPrice,
              taxRate: p.taxRate,
              reorderLevel: p.reorderLevel,
              trackExpiry: p.trackExpiry,
              trackInventory: true,
              isActive: true,
            },
          });
          productId = created.id;
          createdCount++;
        }

        if (p.initialStock > 0 && targetWarehouse) {
          const existingStock = await tx.stock.findUnique({
            where: {
              productId_warehouseId: {
                productId,
                warehouseId: targetWarehouse.id,
              },
            },
          });

          if (!existingStock) {
            const totalValue = roundMoney(p.initialStock * p.costPrice);
            const stock = await tx.stock.create({
              data: {
                productId,
                warehouseId: targetWarehouse.id,
                quantity: p.initialStock,
                reservedQuantity: 0,
                availableQuantity: p.initialStock,
                avgCost: p.costPrice,
                totalValue,
              },
            });

            await tx.stockBatch.create({
              data: {
                stockId: stock.id,
                quantity: p.initialStock,
                costPrice: p.costPrice,
              },
            });

            await tx.stockMovement.create({
              data: {
                productId,
                warehouseId: targetWarehouse.id,
                movementType: "OPENING_BALANCE",
                quantity: p.initialStock,
                quantityBefore: 0,
                quantityAfter: p.initialStock,
                unitCost: p.costPrice,
                totalCost: totalValue,
                referenceType: "bulk_import",
                referenceId: productId,
                notes: "رصيد افتتاحي من الاستيراد الجماعي",
                userId: session.user.id,
              },
            });
          }
        }
      }

      return { createdCount, updatedCount };
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "product_import",
        resourceId: file.name,
        newData: sanitizeAuditData({
          fileName: file.name,
          createdCount: commitResult.createdCount,
          updatedCount: commitResult.updatedCount,
          errorsCount: summary.errors,
        }),
      },
    });

    return NextResponse.json({
      mode: "commit",
      createdCount: commitResult.createdCount,
      updatedCount: commitResult.updatedCount,
      errorsCount: summary.errors,
      summary,
      errors: evaluatedRows
        .filter((r) => r.status === "error")
        .map(({ rowNumber, sku, nameAr, errors }) => ({
          rowNumber,
          sku,
          nameAr,
          errors,
        })),
    });
  } catch (error) {
    console.error("Error importing products:", error);
    return NextResponse.json(
      { error: "فشل في معالجة ملف استيراد المنتجات" },
      { status: 500 }
    );
  }
}

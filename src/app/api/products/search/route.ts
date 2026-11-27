import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { getSystemSettings } from "@/lib/settings";
import { parseWeightedBarcode } from "@/lib/weighted-barcode";
import { roundQty } from "@/lib/date-utils";

const PRODUCT_SEARCH_INCLUDE = {
  category: true,
  brand: true,
  unit: true,
  barcodes: true,
  productUnits: {
    include: { unit: true },
  },
  stock: {
    include: {
      warehouse: true,
    },
  },
};

// Search products by barcode (exact, product-unit, or weighted scale) or query
export async function GET(request: NextRequest) {
  try {
    const { error } = await requirePermission("products", "read");
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const barcode = searchParams.get("barcode")?.trim();
    const query = searchParams.get("q")?.trim();

    if (!barcode && !query) {
      return NextResponse.json(
        { error: "يجب توفير barcode أو q للبحث" },
        { status: 400 }
      );
    }

    if (barcode) {
      // 1. Exact match on primary barcode, additional barcodes, or product units
      const exactProduct = await prisma.product.findFirst({
        where: {
          isActive: true,
          OR: [
            { barcode },
            { barcodes: { some: { barcode } } },
            { productUnits: { some: { barcode } } },
          ],
        },
        include: PRODUCT_SEARCH_INCLUDE,
      });

      if (exactProduct) {
        const matchedUnit = exactProduct.productUnits.find(
          (pu) => pu.barcode === barcode
        );
        if (matchedUnit) {
          return NextResponse.json({
            ...exactProduct,
            matchedUnitId: matchedUnit.unitId,
            matchedProductUnit: matchedUnit,
          });
        }
        return NextResponse.json(exactProduct);
      }

      // 2. Try weighted scale barcode (EAN-13)
      const settings = await getSystemSettings(prisma);
      const weighted = parseWeightedBarcode(barcode, settings);

      if (weighted) {
        const codeCandidates = Array.from(
          new Set(
            [
              weighted.itemCode,
              weighted.itemCode.replace(/^0+/, ""),
            ].filter((c) => c.length > 0)
          )
        );

        const weightedMatches = await prisma.product.findMany({
          where: {
            isActive: true,
            OR: [
              { barcode: { in: codeCandidates } },
              { sku: { in: codeCandidates } },
              { barcodes: { some: { barcode: { in: codeCandidates } } } },
              {
                barcode: {
                  startsWith: `${weighted.prefix}${weighted.itemCode}`,
                },
              },
            ],
          },
          include: PRODUCT_SEARCH_INCLUDE,
          take: 5,
        });

        const matchedProduct =
          weightedMatches.find(
            (p) =>
              p.barcode === weighted.itemCode ||
              p.sku === weighted.itemCode ||
              p.barcodes.some((b) => b.barcode === weighted.itemCode)
          ) || weightedMatches[0];

        if (matchedProduct) {
          const sellingPrice = Number(matchedProduct.sellingPrice);
          const computedQty =
            weighted.mode === "PRICE"
              ? sellingPrice > 0
                ? roundQty((weighted.totalPrice || 0) / sellingPrice)
                : 0
              : roundQty(weighted.weightKg || 0);

          if (computedQty > 0) {
            return NextResponse.json({
              ...matchedProduct,
              weightedMatch: {
                ...weighted,
                quantity: computedQty,
              },
            });
          }
        }
      }

      return NextResponse.json(
        { error: "المنتج غير موجود" },
        { status: 404 }
      );
    }

    if (query) {
      const products = await prisma.product.findMany({
        where: {
          isActive: true,
          OR: [
            { name: { contains: query, mode: "insensitive" } },
            { nameAr: { contains: query, mode: "insensitive" } },
            { sku: { contains: query, mode: "insensitive" } },
            { barcode: { contains: query, mode: "insensitive" } },
            {
              barcodes: {
                some: { barcode: { contains: query, mode: "insensitive" } },
              },
            },
            {
              productUnits: {
                some: { barcode: { contains: query, mode: "insensitive" } },
              },
            },
          ],
        },
        include: PRODUCT_SEARCH_INCLUDE,
        take: 20,
        orderBy: { nameAr: "asc" },
      });

      return NextResponse.json(products);
    }

    return NextResponse.json(
      { error: "خطأ في معاملات البحث" },
      { status: 400 }
    );
  } catch (error) {
    console.error("Error searching products:", error);
    return NextResponse.json(
      { error: "فشل في البحث عن المنتجات" },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// Search products by barcode or name
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const barcode = searchParams.get("barcode");
    const query = searchParams.get("q");

    if (!barcode && !query) {
      return NextResponse.json(
        { error: "يجب توفير barcode أو q للبحث" },
        { status: 400 }
      );
    }

    let product;

    if (barcode) {
      // Search by barcode (exact match)
      product = await prisma.product.findFirst({
        where: {
          OR: [
            { barcode: barcode },
            {
              barcodes: {
                some: {
                  barcode: barcode,
                },
              },
            },
          ],
          isActive: true,
        },
        include: {
          category: true,
          brand: true,
          unit: true,
          stock: {
            include: {
              warehouse: true,
            },
          },
        },
      });

      if (!product) {
        return NextResponse.json(
          { error: "المنتج غير موجود" },
          { status: 404 }
        );
      }

      return NextResponse.json(product);
    }

    if (query) {
      // Search by name, SKU, or barcode (partial match)
      const products = await prisma.product.findMany({
        where: {
          AND: [
            {
              OR: [
                { name: { contains: query, mode: "insensitive" } },
                { nameAr: { contains: query, mode: "insensitive" } },
                { sku: { contains: query, mode: "insensitive" } },
                { barcode: { contains: query, mode: "insensitive" } },
              ],
            },
            { isActive: true },
          ],
        },
        include: {
          category: true,
          brand: true,
          unit: true,
          stock: {
            include: {
              warehouse: true,
            },
          },
        },
        take: 20,
        orderBy: {
          nameAr: "asc",
        },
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

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// GET inventory for all products
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const warehouseId = searchParams.get("warehouseId");
    const lowStock = searchParams.get("lowStock") === "true";
    const page = parseInt(searchParams.get("page") || "1");
    const limit = parseInt(searchParams.get("limit") || "50");

    const skip = (page - 1) * limit;

    const where: any = {};

    if (warehouseId) {
      where.warehouseId = warehouseId;
    }

    const stock = await prisma.stock.findMany({
      where,
      include: {
        product: {
          include: {
            category: true,
            brand: true,
            unit: true,
          },
        },
        warehouse: true,
      },
      orderBy: {
        product: {
          nameAr: "asc",
        },
      },
      skip,
      take: limit,
    });

    // Filter low stock if requested
    let filteredStock = stock;
    if (lowStock) {
      filteredStock = stock.filter(
        (s) =>
          Number(s.availableQuantity) <= (s.product.reorderLevel || 0) &&
          Number(s.availableQuantity) > 0
      );
    }

    const total = filteredStock.length;

    return NextResponse.json({
      stock: filteredStock,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Error fetching inventory:", error);
    return NextResponse.json(
      { error: "فشل في جلب المخزون" },
      { status: 500 }
    );
  }
}

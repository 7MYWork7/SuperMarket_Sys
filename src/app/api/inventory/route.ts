import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";

// GET inventory for all products with accurate filtering & pagination
export async function GET(request: NextRequest) {
  try {
    const { error } = await requirePermission("inventory", "read");
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const warehouseId = searchParams.get("warehouseId");
    const lowStock = searchParams.get("lowStock") === "true";
    const outOfStock = searchParams.get("outOfStock") === "true";
    const search = (searchParams.get("search") || "").trim().toLowerCase();
    const sortBy = searchParams.get("sortBy") || "name";
    const sortOrder = searchParams.get("sortOrder") === "desc" ? "desc" : "asc";
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.max(1, parseInt(searchParams.get("limit") || "20", 10));

    const where: Record<string, unknown> = {};
    if (warehouseId) {
      where.warehouseId = warehouseId;
    }

    const allStock = await prisma.stock.findMany({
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
    });

    // Global stats for the selected warehouse filter
    const totalValue = allStock.reduce(
      (sum, s) => sum + Number(s.totalValue),
      0
    );
    const lowStockItems = allStock.filter(
      (s) =>
        Number(s.availableQuantity) <= (s.product.reorderLevel || 0) &&
        Number(s.availableQuantity) > 0
    ).length;
    const outOfStockItems = allStock.filter(
      (s) => Number(s.availableQuantity) <= 0
    ).length;

    // Apply filters BEFORE pagination
    let filteredStock = allStock;

    if (search) {
      filteredStock = filteredStock.filter(
        (s) =>
          s.product.nameAr.toLowerCase().includes(search) ||
          s.product.name.toLowerCase().includes(search) ||
          s.product.sku.toLowerCase().includes(search) ||
          (s.product.barcode?.toLowerCase().includes(search) ?? false) ||
          s.warehouse.nameAr.toLowerCase().includes(search)
      );
    }

    if (lowStock) {
      filteredStock = filteredStock.filter(
        (s) =>
          Number(s.availableQuantity) <= (s.product.reorderLevel || 0) &&
          Number(s.availableQuantity) > 0
      );
    }

    if (outOfStock) {
      filteredStock = filteredStock.filter(
        (s) => Number(s.availableQuantity) <= 0
      );
    }

    filteredStock.sort((a, b) => {
      switch (sortBy) {
        case "quantity": {
          const diff =
            Number(a.availableQuantity) - Number(b.availableQuantity);
          return sortOrder === "asc" ? diff : -diff;
        }
        case "value": {
          const diff = Number(a.totalValue) - Number(b.totalValue);
          return sortOrder === "asc" ? diff : -diff;
        }
        case "name":
        default: {
          const cmp = a.product.nameAr.localeCompare(b.product.nameAr);
          return sortOrder === "asc" ? cmp : -cmp;
        }
      }
    });

    const total = filteredStock.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const startIndex = (safePage - 1) * limit;
    const paginatedStock = filteredStock.slice(startIndex, startIndex + limit);

    return NextResponse.json({
      stock: paginatedStock,
      stats: {
        totalProducts: allStock.length,
        totalValue,
        lowStockItems,
        outOfStockItems,
      },
      pagination: {
        total,
        page: safePage,
        limit,
        totalPages,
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

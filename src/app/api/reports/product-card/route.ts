import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import {
  parseStartOfDay,
  parseEndOfDay,
  roundMoney,
  roundQty,
} from "@/lib/date-utils";

export async function GET(request: NextRequest) {
  try {
    const { error } = await requirePermission("reports", "read");
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const productId = searchParams.get("productId")?.trim();
    const warehouseId = searchParams.get("warehouseId")?.trim() || "";
    const startDateParam = searchParams.get("startDate")?.trim() || "";
    const endDateParam = searchParams.get("endDate")?.trim() || "";

    if (!productId) {
      return NextResponse.json(
        { error: "معرف المنتج مطلوب" },
        { status: 400 }
      );
    }

    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: {
        category: { select: { id: true, nameAr: true } },
        unit: { select: { id: true, nameAr: true } },
        stock: {
          where: warehouseId ? { warehouseId } : undefined,
          include: {
            warehouse: { select: { id: true, nameAr: true, code: true } },
            batches: {
              where: { quantity: { gt: 0 } },
              orderBy: [{ expiryDate: "asc" }, { receivedDate: "asc" }],
            },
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

    const startBound = startDateParam ? parseStartOfDay(startDateParam) : null;
    const endBound = endDateParam ? parseEndOfDay(endDateParam) : null;

    const allMovements = await prisma.stockMovement.findMany({
      where: {
        productId,
        ...(warehouseId ? { warehouseId } : {}),
      },
      include: {
        warehouse: { select: { id: true, nameAr: true } },
        user: { select: { id: true, fullName: true } },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });

    const currentStock = roundQty(
      product.stock.reduce((sum, s) => sum + Number(s.quantity), 0)
    );
    const currentValue = roundMoney(
      product.stock.reduce((sum, s) => sum + Number(s.totalValue), 0)
    );

    const periodMovements: typeof allMovements = [];
    let afterEndNet = 0;
    let netInPeriod = 0;
    let totalIn = 0;
    let totalOut = 0;

    for (const m of allMovements) {
      const qty = Number(m.quantity);
      if (endBound && m.createdAt > endBound) {
        afterEndNet = roundQty(afterEndNet + qty);
        continue;
      }
      if (startBound && m.createdAt < startBound) {
        continue;
      }
      periodMovements.push(m);
      netInPeriod = roundQty(netInPeriod + qty);
      if (qty >= 0) {
        totalIn = roundQty(totalIn + qty);
      } else {
        totalOut = roundQty(totalOut + Math.abs(qty));
      }
    }

    const closingBalance = roundQty(currentStock - afterEndNet);
    const openingBalance = roundQty(closingBalance - netInPeriod);

    let running = openingBalance;
    const movements = periodMovements.map((m) => {
      const qty = roundQty(Number(m.quantity));
      const balanceBefore = running;
      running = roundQty(running + qty);
      return {
        id: m.id,
        createdAt: m.createdAt,
        movementType: m.movementType,
        quantity: qty,
        balanceBefore,
        balanceAfter: running,
        unitCost: m.unitCost !== null ? Number(m.unitCost) : null,
        totalCost: m.totalCost !== null ? Number(m.totalCost) : null,
        referenceType: m.referenceType,
        referenceId: m.referenceId,
        notes: m.notes,
        warehouseNameAr: m.warehouse.nameAr,
        userName: m.user.fullName,
      };
    });

    const activeBatches = product.stock.flatMap((s) =>
      s.batches.map((b) => ({
        id: b.id,
        warehouseNameAr: s.warehouse.nameAr,
        batchNumber: b.batchNumber,
        quantity: roundQty(Number(b.quantity)),
        costPrice: roundMoney(Number(b.costPrice)),
        expiryDate: b.expiryDate,
        receivedDate: b.receivedDate,
      }))
    );

    return NextResponse.json({
      product: {
        id: product.id,
        nameAr: product.nameAr,
        sku: product.sku,
        barcode: product.barcode,
        categoryNameAr: product.category.nameAr,
        unitNameAr: product.unit.nameAr,
        sellingPrice: Number(product.sellingPrice),
        costPrice: Number(product.costPrice),
      },
      summary: {
        openingBalance,
        totalIn,
        totalOut,
        closingBalance,
        currentStock,
        currentValue,
        movementsCount: movements.length,
      },
      movements,
      activeBatches,
    });
  } catch (error) {
    console.error("Error generating product card report:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء كارت الصنف" },
      { status: 500 }
    );
  }
}

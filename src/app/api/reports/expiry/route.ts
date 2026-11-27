import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { roundMoney, roundQty } from "@/lib/date-utils";

export async function GET(request: NextRequest) {
  try {
    const { error } = await requirePermission("reports", "read");
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const daysParam = parseInt(searchParams.get("days") || "30", 10);
    const days = Number.isFinite(daysParam) && daysParam > 0 ? daysParam : 30;
    const statusFilter = searchParams.get("status") || "all";
    const warehouseId = searchParams.get("warehouseId") || "";
    const search = searchParams.get("search")?.trim() || "";

    const now = new Date();
    const todayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      0,
      0,
      0,
      0
    );

    const batches = await prisma.stockBatch.findMany({
      where: {
        quantity: { gt: 0 },
        expiryDate: { not: null },
        stock: {
          ...(warehouseId ? { warehouseId } : {}),
          product: {
            isActive: true,
            ...(search
              ? {
                  OR: [
                    { nameAr: { contains: search, mode: "insensitive" } },
                    { name: { contains: search, mode: "insensitive" } },
                    { sku: { contains: search, mode: "insensitive" } },
                    { barcode: { contains: search, mode: "insensitive" } },
                  ],
                }
              : {}),
          },
        },
      },
      include: {
        stock: {
          include: {
            product: {
              include: {
                category: { select: { id: true, nameAr: true } },
                unit: { select: { id: true, nameAr: true } },
              },
            },
            warehouse: {
              select: { id: true, nameAr: true, code: true },
            },
          },
        },
      },
      orderBy: [{ expiryDate: "asc" }, { receivedDate: "asc" }],
    });

    let expiredCount = 0;
    let expiringSoonCount = 0;
    let safeCount = 0;
    let totalAtRiskValue = 0;

    const mapped = batches
      .map((batch) => {
        if (!batch.expiryDate) return null;
        const expiryStart = new Date(
          batch.expiryDate.getFullYear(),
          batch.expiryDate.getMonth(),
          batch.expiryDate.getDate(),
          0,
          0,
          0,
          0
        );
        const daysRemaining = Math.ceil(
          (expiryStart.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24)
        );
        const quantity = roundQty(Number(batch.quantity));
        const costPrice = roundMoney(Number(batch.costPrice));
        const totalValue = roundMoney(quantity * costPrice);

        let status: "expired" | "expiring" | "safe";
        if (daysRemaining < 0) {
          status = "expired";
          expiredCount++;
          totalAtRiskValue = roundMoney(totalAtRiskValue + totalValue);
        } else if (daysRemaining <= days) {
          status = "expiring";
          expiringSoonCount++;
          totalAtRiskValue = roundMoney(totalAtRiskValue + totalValue);
        } else {
          status = "safe";
          safeCount++;
        }

        return {
          id: batch.id,
          batchNumber: batch.batchNumber,
          expiryDate: batch.expiryDate,
          receivedDate: batch.receivedDate,
          daysRemaining,
          status,
          quantity,
          costPrice,
          totalValue,
          stockId: batch.stockId,
          product: {
            id: batch.stock.product.id,
            nameAr: batch.stock.product.nameAr,
            sku: batch.stock.product.sku,
            barcode: batch.stock.product.barcode,
            categoryNameAr: batch.stock.product.category.nameAr,
            unitNameAr: batch.stock.product.unit.nameAr,
          },
          warehouse: batch.stock.warehouse,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    const filteredBatches = mapped.filter((item) => {
      if (statusFilter === "expired") return item.status === "expired";
      if (statusFilter === "expiring") return item.status === "expiring";
      if (statusFilter === "at_risk")
        return item.status === "expired" || item.status === "expiring";
      if (statusFilter === "safe") return item.status === "safe";
      return true;
    });

    return NextResponse.json({
      summary: {
        expiredCount,
        expiringSoonCount,
        safeCount,
        totalAtRiskValue,
        totalTrackedBatches: mapped.length,
        thresholdDays: days,
      },
      batches: filteredBatches,
    });
  } catch (error) {
    console.error("Error generating expiry report:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء تقرير الصلاحية" },
      { status: 500 }
    );
  }
}

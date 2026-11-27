import type { Prisma } from "@prisma/client";
import { roundQty } from "@/lib/date-utils";

export interface DeductedBatchInfo {
  batchId: string;
  batchNumber: string | null;
  expiryDate: Date | null;
  deductedQuantity: number;
}

/**
 * Deduct stock batches following FEFO (First Expired, First Out).
 * Batches with an expiryDate are consumed first in ascending expiry order,
 * followed by non-expiring batches in ascending receivedDate order.
 * If specificBatchId is provided, it is consumed first.
 */
export async function deductStockBatchesFEFO(
  tx: Prisma.TransactionClient,
  stockId: string,
  baseQuantity: number,
  specificBatchId?: string
): Promise<DeductedBatchInfo[]> {
  let remaining = roundQty(baseQuantity);
  if (remaining <= 0) return [];

  const batches = await tx.stockBatch.findMany({
    where: {
      stockId,
      quantity: { gt: 0 },
    },
    orderBy: [{ receivedDate: "asc" }],
  });

  if (batches.length === 0) return [];

  // Sort strictly: specific batch first (if any), then non-null expiryDate asc, then null expiryDate by receivedDate asc
  const sorted = [...batches].sort((a, b) => {
    if (specificBatchId) {
      if (a.id === specificBatchId && b.id !== specificBatchId) return -1;
      if (b.id === specificBatchId && a.id !== specificBatchId) return 1;
    }

    const aHasExp = a.expiryDate !== null;
    const bHasExp = b.expiryDate !== null;
    if (aHasExp && !bHasExp) return -1;
    if (!aHasExp && bHasExp) return 1;

    if (aHasExp && bHasExp && a.expiryDate && b.expiryDate) {
      const diff = a.expiryDate.getTime() - b.expiryDate.getTime();
      if (diff !== 0) return diff;
    }

    return a.receivedDate.getTime() - b.receivedDate.getTime();
  });

  const deducted: DeductedBatchInfo[] = [];

  for (const batch of sorted) {
    if (remaining <= 0.0001) break;
    const available = roundQty(Number(batch.quantity));
    if (available <= 0) continue;

    const toDeduct = roundQty(Math.min(available, remaining));
    const nextQty = roundQty(Math.max(0, available - toDeduct));

    await tx.stockBatch.update({
      where: { id: batch.id },
      data: { quantity: nextQty },
    });

    deducted.push({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      expiryDate: batch.expiryDate,
      deductedQuantity: toDeduct,
    });

    remaining = roundQty(remaining - toDeduct);
  }

  return deducted;
}

/**
 * Restore returned/adjusted positive quantity into an active StockBatch
 * or create a new StockBatch when no eligible batch exists.
 */
export async function restoreStockBatch(
  tx: Prisma.TransactionClient,
  stockId: string,
  baseQuantity: number,
  costPrice: number,
  batchNumber?: string | null,
  expiryDate?: Date | null
): Promise<void> {
  const qty = roundQty(baseQuantity);
  if (qty <= 0) return;

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  if (batchNumber) {
    const exact = await tx.stockBatch.findFirst({
      where: {
        stockId,
        batchNumber,
      },
      orderBy: { receivedDate: "desc" },
    });
    if (exact) {
      await tx.stockBatch.update({
        where: { id: exact.id },
        data: { quantity: roundQty(Number(exact.quantity) + qty) },
      });
      return;
    }
  }

  const latestActive = await tx.stockBatch.findFirst({
    where: {
      stockId,
      OR: [{ expiryDate: null }, { expiryDate: { gte: todayStart } }],
    },
    orderBy: [{ receivedDate: "desc" }],
  });

  if (latestActive && !expiryDate) {
    await tx.stockBatch.update({
      where: { id: latestActive.id },
      data: { quantity: roundQty(Number(latestActive.quantity) + qty) },
    });
    return;
  }

  await tx.stockBatch.create({
    data: {
      stockId,
      batchNumber: batchNumber || null,
      quantity: qty,
      costPrice,
      expiryDate: expiryDate || null,
    },
  });
}

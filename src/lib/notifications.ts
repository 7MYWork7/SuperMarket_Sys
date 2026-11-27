import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  getBooleanSetting,
  getNumericSetting,
  getSystemSettings,
} from "@/lib/settings";
import { roundMoney, roundQty } from "@/lib/date-utils";

export async function getNotificationRecipientIds(
  db: PrismaClient = prisma
): Promise<string[]> {
  const users = await db.user.findMany({
    where: {
      isActive: true,
      OR: [
        { role: { name: { in: ["Admin", "Manager"] } } },
        {
          role: {
            permissions: {
              some: {
                permission: {
                  OR: [
                    { resource: "reports", action: "read" },
                    { resource: "inventory", action: "update" },
                  ],
                },
              },
            },
          },
        },
      ],
    },
    select: { id: true },
  });

  return Array.from(new Set(users.map((u) => u.id)));
}

export async function createDeduplicatedNotification(
  db: PrismaClient,
  params: {
    type: string;
    title: string;
    titleAr: string;
    message: string;
    messageAr: string;
    dedupeKey: string;
    data?: Record<string, unknown>;
    recipientIds?: string[];
  }
): Promise<number> {
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const existing = await db.notification.findFirst({
    where: {
      type: params.type,
      data: {
        path: ["dedupeKey"],
        equals: params.dedupeKey,
      },
      OR: [{ isRead: false }, { createdAt: { gte: since24h } }],
    },
    select: { id: true },
  });

  if (existing) return 0;

  const recipients =
    params.recipientIds && params.recipientIds.length > 0
      ? params.recipientIds
      : await getNotificationRecipientIds(db);

  if (recipients.length === 0) return 0;

  const payloadData: Prisma.InputJsonObject = {
    ...(params.data || {}),
    dedupeKey: params.dedupeKey,
  } as Prisma.InputJsonObject;

  await db.notification.createMany({
    data: recipients.map((userId) => ({
      userId,
      type: params.type,
      title: params.title,
      titleAr: params.titleAr,
      message: params.message,
      messageAr: params.messageAr,
      data: payloadData,
      isRead: false,
    })),
  });

  return 1;
}

export async function checkLowStockNotifications(
  productIds?: string[],
  warehouseId?: string
): Promise<number> {
  try {
    if (productIds && productIds.length === 0) return 0;

    const settings = await getSystemSettings(prisma);
    if (
      !getBooleanSetting(settings, "enableNotifications", true) ||
      !getBooleanSetting(settings, "enableLowStockAlerts", true)
    ) {
      return 0;
    }

    const globalThreshold = getNumericSetting(
      settings,
      "lowStockThreshold",
      10
    );

    const stocks = await prisma.stock.findMany({
      where: {
        ...(productIds ? { productId: { in: productIds } } : {}),
        ...(warehouseId ? { warehouseId } : {}),
        product: {
          isActive: true,
          trackInventory: true,
        },
      },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            nameAr: true,
            sku: true,
            reorderLevel: true,
          },
        },
        warehouse: {
          select: { id: true, name: true, nameAr: true },
        },
      },
    });

    const recipients = await getNotificationRecipientIds(prisma);
    if (recipients.length === 0) return 0;

    let created = 0;
    for (const stock of stocks) {
      const threshold =
        stock.product.reorderLevel > 0
          ? stock.product.reorderLevel
          : globalThreshold;
      const available = roundQty(Number(stock.availableQuantity));
      if (available <= threshold) {
        const isOut = available <= 0;
        created += await createDeduplicatedNotification(prisma, {
          type: "low_stock",
          title: isOut
            ? `Out of stock: ${stock.product.name}`
            : `Low stock: ${stock.product.name}`,
          titleAr: isOut
            ? `نفاد المخزون: ${stock.product.nameAr}`
            : `تنبيه انخفاض المخزون: ${stock.product.nameAr}`,
          message: `Available quantity in ${stock.warehouse.name} is ${available} (threshold: ${threshold}).`,
          messageAr: `الكمية المتوفرة من "${stock.product.nameAr}" في "${stock.warehouse.nameAr}" هي ${available} (الحد الأدنى: ${threshold}).`,
          dedupeKey: `low_stock:${stock.productId}:${stock.warehouseId}:${isOut ? "out" : "low"}`,
          data: {
            productId: stock.productId,
            warehouseId: stock.warehouseId,
            availableQuantity: available,
            threshold,
          },
          recipientIds: recipients,
        });
      }
    }

    return created;
  } catch (error) {
    console.error("Error checking low stock notifications:", error);
    return 0;
  }
}

export async function checkExpiryNotifications(
  warehouseId?: string
): Promise<number> {
  try {
    const settings = await getSystemSettings(prisma);
    if (
      !getBooleanSetting(settings, "enableNotifications", true) ||
      !getBooleanSetting(settings, "enableExpiryAlerts", true)
    ) {
      return 0;
    }

    const alertDays = Math.max(
      1,
      Math.round(getNumericSetting(settings, "expiryAlertDays", 30))
    );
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
    const cutoffDate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + alertDays,
      23,
      59,
      59,
      999
    );

    const batches = await prisma.stockBatch.findMany({
      where: {
        quantity: { gt: 0 },
        expiryDate: { not: null, lte: cutoffDate },
        stock: {
          ...(warehouseId ? { warehouseId } : {}),
          product: { isActive: true },
        },
      },
      include: {
        stock: {
          include: {
            product: { select: { id: true, name: true, nameAr: true } },
            warehouse: { select: { id: true, name: true, nameAr: true } },
          },
        },
      },
    });

    if (batches.length === 0) return 0;
    const recipients = await getNotificationRecipientIds(prisma);
    if (recipients.length === 0) return 0;

    let created = 0;
    for (const batch of batches) {
      if (!batch.expiryDate) continue;
      const isExpired = batch.expiryDate < todayStart;
      const daysRemaining = Math.ceil(
        (batch.expiryDate.getTime() - todayStart.getTime()) /
          (1000 * 60 * 60 * 24)
      );
      const qty = roundQty(Number(batch.quantity));
      const dateStr = batch.expiryDate.toISOString().split("T")[0];

      created += await createDeduplicatedNotification(prisma, {
        type: "expiry_alert",
        title: isExpired
          ? `Expired batch: ${batch.stock.product.name}`
          : `Expiring soon: ${batch.stock.product.name}`,
        titleAr: isExpired
          ? `تشغيلة منتهية الصلاحية: ${batch.stock.product.nameAr}`
          : `قرب انتهاء صلاحية: ${batch.stock.product.nameAr}`,
        message: `Batch ${batch.batchNumber || batch.id} (${qty} units) expires on ${dateStr}.`,
        messageAr: isExpired
          ? `انتهت صلاحية "${batch.stock.product.nameAr}" (تشغيلة ${batch.batchNumber || "-"}، كمية ${qty}) في ${dateStr} بمخزن "${batch.stock.warehouse.nameAr}".`
          : `تنتهي صلاحية "${batch.stock.product.nameAr}" (تشغيلة ${batch.batchNumber || "-"}، كمية ${qty}) خلال ${daysRemaining} يوم (${dateStr}) بمخزن "${batch.stock.warehouse.nameAr}".`,
        dedupeKey: `expiry:${batch.id}:${isExpired ? "expired" : "soon"}`,
        data: {
          batchId: batch.id,
          productId: batch.stock.productId,
          warehouseId: batch.stock.warehouseId,
          expiryDate: dateStr,
          daysRemaining,
          quantity: qty,
        },
        recipientIds: recipients,
      });
    }

    return created;
  } catch (error) {
    console.error("Error checking expiry notifications:", error);
    return 0;
  }
}

export async function checkCreditLimitNotification(
  customerId?: string
): Promise<number> {
  try {
    const settings = await getSystemSettings(prisma);
    if (
      !getBooleanSetting(settings, "enableNotifications", true) ||
      !getBooleanSetting(settings, "enableCreditLimitAlerts", true)
    ) {
      return 0;
    }

    const customers = await prisma.customer.findMany({
      where: {
        isActive: true,
        creditLimit: { gt: 0 },
        ...(customerId ? { id: customerId } : {}),
      },
      select: {
        id: true,
        name: true,
        nameAr: true,
        creditLimit: true,
        currentBalance: true,
      },
    });

    if (customers.length === 0) return 0;
    const recipients = await getNotificationRecipientIds(prisma);
    if (recipients.length === 0) return 0;

    let created = 0;
    for (const customer of customers) {
      const limit = Number(customer.creditLimit);
      const balance = Number(customer.currentBalance);
      if (limit <= 0 || balance < limit * 0.8) continue;

      const exceeded = balance >= limit;
      created += await createDeduplicatedNotification(prisma, {
        type: "credit_limit",
        title: exceeded
          ? `Credit limit reached: ${customer.name}`
          : `Near credit limit: ${customer.name}`,
        titleAr: exceeded
          ? `تجاوز الحد الائتماني: ${customer.nameAr}`
          : `اقتراب من الحد الائتماني: ${customer.nameAr}`,
        message: `Customer balance is ${roundMoney(balance)} / ${roundMoney(limit)}.`,
        messageAr: `رصيد العميل "${customer.nameAr}" الحالي ${roundMoney(balance)} من أصل حد ائتماني ${roundMoney(limit)}.`,
        dedupeKey: `credit_limit:${customer.id}:${exceeded ? "exceeded" : "near"}`,
        data: {
          customerId: customer.id,
          currentBalance: roundMoney(balance),
          creditLimit: roundMoney(limit),
        },
        recipientIds: recipients,
      });
    }

    return created;
  } catch (error) {
    console.error("Error checking credit limit notifications:", error);
    return 0;
  }
}

export async function checkCashDiscrepancyNotification(params: {
  cashRegisterId: string;
  registerNameAr: string;
  cashierName: string;
  difference: number;
  expectedCash: number;
  actualCash: number;
}): Promise<number> {
  try {
    const diff = roundMoney(params.difference);
    if (Math.abs(diff) < 0.01) return 0;

    const settings = await getSystemSettings(prisma);
    if (
      !getBooleanSetting(settings, "enableNotifications", true) ||
      !getBooleanSetting(settings, "enableCashDiscrepancyAlerts", true)
    ) {
      return 0;
    }

    const label = diff < 0 ? "عجز" : "زيادة";
    return await createDeduplicatedNotification(prisma, {
      type: "cash_discrepancy",
      title: `Cash register discrepancy on ${params.registerNameAr}`,
      titleAr: `${label} في إغلاق صندوق: ${params.registerNameAr}`,
      message: `Cashier ${params.cashierName} closed register with difference ${diff}.`,
      messageAr: `أغلق ${params.cashierName} صندوق "${params.registerNameAr}" بفارق ${diff} (${label}): المتوقع ${roundMoney(params.expectedCash)} والفعلي ${roundMoney(params.actualCash)}.`,
      dedupeKey: `cash_discrepancy:${params.cashRegisterId}`,
      data: {
        cashRegisterId: params.cashRegisterId,
        difference: diff,
        expectedCash: roundMoney(params.expectedCash),
        actualCash: roundMoney(params.actualCash),
      },
    });
  } catch (error) {
    console.error("Error checking cash discrepancy notification:", error);
    return 0;
  }
}

export async function runNotificationScan(): Promise<{ createdCount: number }> {
  const [lowStock, expiry, credit] = await Promise.all([
    checkLowStockNotifications(),
    checkExpiryNotifications(),
    checkCreditLimitNotification(),
  ]);

  return {
    createdCount: lowStock + expiry + credit,
  };
}

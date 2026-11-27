import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  requirePermission,
  SAFE_USER_SELECT,
  sanitizeAuditData,
} from "@/lib/rbac";
import {
  parseStartOfDay,
  parseEndOfDay,
  roundMoney,
  roundQty,
} from "@/lib/date-utils";
import {
  nextSequence,
  getDateKeySegment,
  formatDailyDocNumber,
} from "@/lib/sequences";
import { deductStockBatchesFEFO } from "@/lib/inventory-batches";
import { checkLowStockNotifications } from "@/lib/notifications";
import { z } from "zod";

const purchaseReturnItemSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().positive(),
});

const purchaseReturnSchema = z.object({
  purchaseId: z.string().min(1),
  items: z
    .array(purchaseReturnItemSchema)
    .min(1, "يجب إضافة منتج واحد على الأقل"),
  refundMethod: z.enum(["CASH", "CARD", "BANK_TRANSFER", "CREDIT", "MIXED"]),
  notes: z.string().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const { error } = await requirePermission("purchases", "read");
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.max(1, parseInt(searchParams.get("limit") || "20", 10));
    const search = searchParams.get("search") || "";
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};

    if (search) {
      where.OR = [
        { returnNumber: { contains: search, mode: "insensitive" } },
        {
          purchase: {
            purchaseNumber: { contains: search, mode: "insensitive" },
          },
        },
      ];
    }

    if (startDate || endDate) {
      const dateFilter: Record<string, Date> = {};
      if (startDate) dateFilter.gte = parseStartOfDay(startDate);
      if (endDate) dateFilter.lte = parseEndOfDay(endDate);
      where.returnDate = dateFilter;
    }

    const [returns, total] = await Promise.all([
      prisma.purchaseReturn.findMany({
        where,
        include: {
          user: { select: SAFE_USER_SELECT },
          purchase: {
            select: {
              id: true,
              purchaseNumber: true,
              supplier: {
                select: { id: true, nameAr: true },
              },
            },
          },
          items: {
            include: {
              product: {
                select: { id: true, nameAr: true, name: true },
              },
            },
          },
        },
        orderBy: { returnDate: "desc" },
        skip,
        take: limit,
      }),
      prisma.purchaseReturn.count({ where }),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));

    return NextResponse.json({
      returns,
      total,
      page,
      totalPages,
      pagination: {
        total,
        page,
        limit,
        totalPages,
      },
    });
  } catch (error) {
    console.error("Error fetching purchase returns:", error);
    return NextResponse.json(
      { error: "فشل في جلب مرتجعات المشتريات" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, error } = await requirePermission("purchases", "create");
    if (error) return error;

    const body = await request.json();
    const validatedData = purchaseReturnSchema.parse(body);

    const purchaseReturn = await prisma.$transaction(async (tx) => {
      const originalPurchase = await tx.purchase.findUnique({
        where: { id: validatedData.purchaseId },
        include: {
          items: {
            include: {
              product: {
                include: {
                  unit: true,
                  productUnits: true,
                },
              },
              unit: true,
            },
          },
          returns: {
            include: { items: true },
          },
          supplier: true,
          warehouse: true,
        },
      });

      if (!originalPurchase) {
        throw new Error("NOT_FOUND");
      }

      if (originalPurchase.status === "CANCELLED") {
        throw new Error("PURCHASE_CANCELLED");
      }

      const purchasedByProduct = new Map<
        string,
        {
          purchasedQty: number;
          returnedQty: number;
          netPreTaxTotal: number;
          taxRate: number;
          factor: number;
          trackInventory: boolean;
          productNameAr: string;
        }
      >();

      for (const item of originalPurchase.items) {
        const qty = Number(item.quantity);
        const matchedPU = item.product.productUnits.find(
          (pu) => pu.unitId === item.unitId
        );
        const factor =
          item.unitId === item.product.unitId
            ? 1
            : matchedPU
              ? Number(matchedPU.conversionFactor || 1) || 1
              : (Number(item.unit?.conversionRate || 1) || 1) /
                (Number(item.product.unit?.conversionRate || 1) || 1);
        const netPreTax = Math.max(
          0,
          Number(item.total) - Number(item.taxAmount)
        );

        const existing = purchasedByProduct.get(item.productId);
        if (existing) {
          existing.purchasedQty += qty;
          existing.netPreTaxTotal += netPreTax;
        } else {
          purchasedByProduct.set(item.productId, {
            purchasedQty: qty,
            returnedQty: 0,
            netPreTaxTotal: netPreTax,
            taxRate: Number(item.taxRate),
            factor,
            trackInventory: item.product.trackInventory,
            productNameAr: item.product.nameAr,
          });
        }
      }

      for (const prevReturn of originalPurchase.returns) {
        for (const retItem of prevReturn.items) {
          const entry = purchasedByProduct.get(retItem.productId);
          if (entry) {
            entry.returnedQty += Number(retItem.quantity);
          }
        }
      }

      const requestedByProduct = new Map<string, number>();
      for (const reqItem of validatedData.items) {
        requestedByProduct.set(
          reqItem.productId,
          roundQty(
            (requestedByProduct.get(reqItem.productId) || 0) + reqItem.quantity
          )
        );
      }

      let serverSubtotal = 0;
      let serverTax = 0;

      const computedItems: Array<{
        productId: string;
        quantity: number;
        baseQuantity: number;
        unitCost: number;
        baseUnitCost: number;
        taxRate: number;
        taxAmount: number;
        total: number;
        trackInventory: boolean;
        productNameAr: string;
      }> = [];

      for (const [productId, reqQty] of Array.from(
        requestedByProduct.entries()
      )) {
        const info = purchasedByProduct.get(productId);
        if (!info) {
          throw new Error("PRODUCT_NOT_IN_PURCHASE");
        }

        const remainingAllowed = roundQty(info.purchasedQty - info.returnedQty);
        if (reqQty > remainingAllowed + 0.0001) {
          throw new Error(
            `OVER_RETURN:${info.productNameAr}:${remainingAllowed}`
          );
        }

        const effectiveUnitCost = roundMoney(
          info.netPreTaxTotal / info.purchasedQty
        );
        const lineSubtotal = roundMoney(effectiveUnitCost * reqQty);
        const lineTax = roundMoney(lineSubtotal * (info.taxRate / 100));
        const lineTotal = roundMoney(lineSubtotal + lineTax);
        const baseQuantity = roundQty(reqQty * info.factor);
        const baseUnitCost = roundMoney(effectiveUnitCost / info.factor);

        serverSubtotal = roundMoney(serverSubtotal + lineSubtotal);
        serverTax = roundMoney(serverTax + lineTax);

        computedItems.push({
          productId,
          quantity: reqQty,
          baseQuantity,
          unitCost: effectiveUnitCost,
          baseUnitCost,
          taxRate: info.taxRate,
          taxAmount: lineTax,
          total: lineTotal,
          trackInventory: info.trackInventory,
          productNameAr: info.productNameAr,
        });
      }

      const serverTotal = roundMoney(serverSubtotal + serverTax);

      // Atomically decrement stock first
      for (const item of computedItems) {
        if (!item.trackInventory) continue;

        const decResult = await tx.stock.updateMany({
          where: {
            productId: item.productId,
            warehouseId: originalPurchase.warehouseId,
            availableQuantity: { gte: item.baseQuantity },
          },
          data: {
            quantity: { decrement: item.baseQuantity },
            availableQuantity: { decrement: item.baseQuantity },
          },
        });

        if (decResult.count === 0) {
          throw new Error(`INSUFFICIENT_STOCK:${item.productNameAr}`);
        }
      }

      const dateKey = getDateKeySegment();
      const seq = await nextSequence(tx, `PRET-${dateKey}`);
      const returnNumber = formatDailyDocNumber("PRET", seq);

      const createdReturn = await tx.purchaseReturn.create({
        data: {
          returnNumber,
          purchaseId: validatedData.purchaseId,
          userId: session.user.id,
          subtotal: serverSubtotal,
          taxAmount: serverTax,
          total: serverTotal,
          refundMethod: validatedData.refundMethod,
          notes: validatedData.notes,
          items: {
            create: computedItems.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
              unitCost: item.unitCost,
              taxRate: item.taxRate,
              taxAmount: item.taxAmount,
              total: item.total,
            })),
          },
        },
        include: {
          user: { select: SAFE_USER_SELECT },
          purchase: {
            select: {
              id: true,
              purchaseNumber: true,
              supplier: { select: { id: true, nameAr: true } },
            },
          },
          items: {
            include: {
              product: { select: { id: true, nameAr: true, name: true } },
            },
          },
        },
      });

      // Record stock valuation update & movements
      for (const item of computedItems) {
        if (!item.trackInventory) continue;
        const updatedStock = await tx.stock.findUnique({
          where: {
            productId_warehouseId: {
              productId: item.productId,
              warehouseId: originalPurchase.warehouseId,
            },
          },
        });

        if (updatedStock) {
          const qtyAfter = Number(updatedStock.quantity);
          const qtyBefore = roundQty(qtyAfter + item.baseQuantity);
          const newTotalValue = roundMoney(
            Math.max(0, qtyAfter) * Number(updatedStock.avgCost)
          );

          await tx.stock.update({
            where: { id: updatedStock.id },
            data: { totalValue: newTotalValue },
          });

          await deductStockBatchesFEFO(tx, updatedStock.id, item.baseQuantity);

          await tx.stockMovement.create({
            data: {
              productId: item.productId,
              warehouseId: originalPurchase.warehouseId,
              movementType: "RETURN_PURCHASE",
              quantity: -item.baseQuantity,
              quantityBefore: qtyBefore,
              quantityAfter: qtyAfter,
              unitCost: item.baseUnitCost,
              totalCost: roundMoney(item.baseUnitCost * item.baseQuantity),
              referenceType: "purchase_return",
              referenceId: createdReturn.id,
              userId: session.user.id,
            },
          });
        }
      }

      // Reduce supplier balance if original purchase was credit/mixed or refund is credited
      if (
        serverTotal > 0 &&
        (originalPurchase.paymentMethod === "CREDIT" ||
          originalPurchase.paymentMethod === "MIXED" ||
          validatedData.refundMethod === "CREDIT")
      ) {
        const supplier = await tx.supplier.findUnique({
          where: { id: originalPurchase.supplierId },
        });
        if (supplier && Number(supplier.currentBalance) > 0) {
          const currentBalance = Number(supplier.currentBalance);
          const creditReduction = roundMoney(
            Math.min(serverTotal, currentBalance)
          );
          const newBalance = roundMoney(
            Math.max(0, currentBalance - creditReduction)
          );

          await tx.supplier.update({
            where: { id: originalPurchase.supplierId },
            data: { currentBalance: newBalance },
          });

          await tx.supplierTransaction.create({
            data: {
              supplierId: originalPurchase.supplierId,
              type: "return",
              amount: creditReduction,
              balanceBefore: currentBalance,
              balanceAfter: newBalance,
              referenceId: createdReturn.id,
            },
          });
        }
      }

      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: "create",
          resource: "purchase_return",
          resourceId: createdReturn.id,
          newData: sanitizeAuditData(createdReturn),
        },
      });

      return createdReturn;
    });

    const returnedProductIds = validatedData.items.map((i) => i.productId);
    if (returnedProductIds.length > 0) {
      await checkLowStockNotifications(returnedProductIds);
    }

    return NextResponse.json(purchaseReturn, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }

    if (error instanceof Error) {
      if (error.message === "NOT_FOUND") {
        return NextResponse.json(
          { error: "فاتورة المشتريات غير موجودة" },
          { status: 404 }
        );
      }
      if (error.message === "PURCHASE_CANCELLED") {
        return NextResponse.json(
          { error: "لا يمكن إرجاع فاتورة ملغاة" },
          { status: 400 }
        );
      }
      if (error.message === "PRODUCT_NOT_IN_PURCHASE") {
        return NextResponse.json(
          { error: "أحد المنتجات غير موجود في فاتورة المشتريات الأصلية" },
          { status: 400 }
        );
      }
      if (error.message.startsWith("OVER_RETURN:")) {
        const [, name, remaining] = error.message.split(":");
        return NextResponse.json(
          {
            error: `الكمية المرتجعة للمنتج "${name}" تتجاوز المتاح للإرجاع (${remaining})`,
          },
          { status: 400 }
        );
      }
      if (error.message.startsWith("INSUFFICIENT_STOCK:")) {
        const name = error.message.slice("INSUFFICIENT_STOCK:".length);
        return NextResponse.json(
          { error: `المخزون الحالي غير كافٍ لإرجاع المنتج: ${name}` },
          { status: 400 }
        );
      }
    }

    console.error("Error creating purchase return:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء مرتجع المشتريات" },
      { status: 500 }
    );
  }
}

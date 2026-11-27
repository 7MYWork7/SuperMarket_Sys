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
import { restoreStockBatch } from "@/lib/inventory-batches";
import { z } from "zod";

const returnItemSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().positive(),
  unitPrice: z.number().min(0).optional(),
  taxRate: z.number().min(0).max(100).optional(),
  total: z.number().min(0).optional(),
});

const saleReturnSchema = z.object({
  saleId: z.string().min(1),
  items: z.array(returnItemSchema).min(1, "يجب إضافة منتج واحد على الأقل"),
  subtotal: z.number().min(0).optional(),
  taxAmount: z.number().min(0).optional(),
  total: z.number().min(0).optional(),
  refundMethod: z.enum(["CASH", "CARD", "BANK_TRANSFER", "CREDIT", "MIXED"]),
  notes: z.string().optional(),
});

// GET all sale returns
export async function GET(request: NextRequest) {
  try {
    const { error } = await requirePermission("sales", "read");
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.max(1, parseInt(searchParams.get("limit") || "20", 10));
    const search = searchParams.get("search");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};

    if (search) {
      where.returnNumber = { contains: search, mode: "insensitive" };
    }

    if (startDate || endDate) {
      const dateFilter: Record<string, Date> = {};
      if (startDate) dateFilter.gte = parseStartOfDay(startDate);
      if (endDate) dateFilter.lte = parseEndOfDay(endDate);
      where.returnDate = dateFilter;
    }

    const [returns, total] = await Promise.all([
      prisma.saleReturn.findMany({
        where,
        include: {
          user: { select: SAFE_USER_SELECT },
          sale: {
            include: {
              customer: true,
              user: { select: SAFE_USER_SELECT },
            },
          },
          items: {
            include: {
              product: true,
            },
          },
        },
        orderBy: { returnDate: "desc" },
        skip,
        take: limit,
      }),
      prisma.saleReturn.count({ where }),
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
    console.error("Error fetching sale returns:", error);
    return NextResponse.json(
      { error: "فشل في جلب مرتجعات المبيعات" },
      { status: 500 }
    );
  }
}

// POST create new sale return
export async function POST(request: NextRequest) {
  try {
    const { session, error } = await requirePermission("sales", "create");
    if (error) return error;

    const body = await request.json();
    const validatedData = saleReturnSchema.parse(body);

    const saleReturn = await prisma.$transaction(async (tx) => {
      const originalSale = await tx.sale.findUnique({
        where: { id: validatedData.saleId },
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
          customer: true,
          warehouse: true,
        },
      });

      if (!originalSale) {
        throw new Error("NOT_FOUND");
      }

      if (originalSale.status === "CANCELLED") {
        throw new Error("SALE_CANCELLED");
      }

      // Build map of sold items & remaining returnable quantities
      const soldByProduct = new Map<
        string,
        {
          soldQty: number;
          returnedQty: number;
          netPreTaxTotal: number;
          taxAmountTotal: number;
          taxRate: number;
          costPriceTotal: number;
          factor: number;
          trackInventory: boolean;
          productNameAr: string;
        }
      >();

      for (const item of originalSale.items) {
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
        const itemTax = Number(item.taxAmount);
        const itemTotal = Number(item.total);
        const netPreTax = Math.max(0, itemTotal - itemTax);

        const existing = soldByProduct.get(item.productId);
        if (existing) {
          existing.soldQty += qty;
          existing.netPreTaxTotal += netPreTax;
          existing.taxAmountTotal += itemTax;
          existing.costPriceTotal += Number(item.costPrice) * qty;
        } else {
          soldByProduct.set(item.productId, {
            soldQty: qty,
            returnedQty: 0,
            netPreTaxTotal: netPreTax,
            taxAmountTotal: itemTax,
            taxRate: Number(item.taxRate),
            costPriceTotal: Number(item.costPrice) * qty,
            factor,
            trackInventory: item.product.trackInventory,
            productNameAr: item.product.nameAr,
          });
        }
      }

      for (const prevReturn of originalSale.returns) {
        for (const retItem of prevReturn.items) {
          const entry = soldByProduct.get(retItem.productId);
          if (entry) {
            entry.returnedQty += Number(retItem.quantity);
          }
        }
      }

      // Aggregate requested items by productId
      const requestedByProduct = new Map<string, number>();
      for (const reqItem of validatedData.items) {
        requestedByProduct.set(
          reqItem.productId,
          roundQty((requestedByProduct.get(reqItem.productId) || 0) + reqItem.quantity)
        );
      }

      let serverSubtotal = 0;
      let serverTax = 0;

      const computedReturnItems: Array<{
        productId: string;
        quantity: number;
        baseQuantity: number;
        unitPrice: number;
        baseCostPrice: number;
        taxRate: number;
        taxAmount: number;
        total: number;
        trackInventory: boolean;
      }> = [];

      for (const [productId, reqQty] of Array.from(requestedByProduct.entries())) {
        const info = soldByProduct.get(productId);
        if (!info) {
          throw new Error("PRODUCT_NOT_IN_SALE");
        }

        const remainingAllowed = roundQty(info.soldQty - info.returnedQty);
        if (reqQty > remainingAllowed + 0.0001) {
          throw new Error(
            `OVER_RETURN:${info.productNameAr}:${remainingAllowed}`
          );
        }

        const effectiveUnitPrice = roundMoney(info.netPreTaxTotal / info.soldQty);
        const unitCostInSaleUnit = info.costPriceTotal / info.soldQty;
        const baseCostPrice = roundMoney(unitCostInSaleUnit / info.factor);

        const lineSubtotal = roundMoney(effectiveUnitPrice * reqQty);
        const lineTax = roundMoney(lineSubtotal * (info.taxRate / 100));
        const lineTotal = roundMoney(lineSubtotal + lineTax);

        serverSubtotal = roundMoney(serverSubtotal + lineSubtotal);
        serverTax = roundMoney(serverTax + lineTax);

        computedReturnItems.push({
          productId,
          quantity: reqQty,
          baseQuantity: roundQty(reqQty * info.factor),
          unitPrice: effectiveUnitPrice,
          baseCostPrice,
          taxRate: info.taxRate,
          taxAmount: lineTax,
          total: lineTotal,
          trackInventory: info.trackInventory,
        });

        // Update running count to check full return status below
        info.returnedQty = roundQty(info.returnedQty + reqQty);
      }

      const serverTotal = roundMoney(serverSubtotal + serverTax);

      const dateKey = getDateKeySegment();
      const seq = await nextSequence(tx, `RET-${dateKey}`);
      const returnNumber = formatDailyDocNumber("RET", seq);

      // Link open cash register if available
      let openRegister = originalSale.cashRegisterId
        ? await tx.cashRegister.findFirst({
            where: {
              id: originalSale.cashRegisterId,
              status: "OPEN",
              closedAt: null,
            },
          })
        : null;
      if (!openRegister) {
        openRegister = await tx.cashRegister.findFirst({
          where: { userId: session.user.id, status: "OPEN", closedAt: null },
          orderBy: { openedAt: "desc" },
        });
      }

      const newReturn = await tx.saleReturn.create({
        data: {
          returnNumber,
          saleId: validatedData.saleId,
          userId: session.user.id,
          cashRegisterId: openRegister?.id || null,
          subtotal: serverSubtotal,
          taxAmount: serverTax,
          total: serverTotal,
          refundMethod: validatedData.refundMethod,
          notes: validatedData.notes,
          items: {
            create: computedReturnItems.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              taxRate: item.taxRate,
              taxAmount: item.taxAmount,
              total: item.total,
            })),
          },
        },
        include: {
          items: true,
        },
      });

      // Restore stock in original warehouse
      let warehouseId: string | null = originalSale.warehouseId || null;
      if (!warehouseId) {
        const defaultWarehouse = await tx.warehouse.findFirst({
          where: { isDefault: true, isActive: true },
        });
        warehouseId = defaultWarehouse?.id || null;
      }

      if (warehouseId) {
        for (const item of computedReturnItems) {
          if (!item.trackInventory) continue;
          const stock = await tx.stock.findUnique({
            where: {
              productId_warehouseId: {
                productId: item.productId,
                warehouseId,
              },
            },
          });

          if (stock) {
            const qtyBefore = Number(stock.quantity);
            const qtyAfter = roundQty(qtyBefore + item.baseQuantity);
            const availAfter = roundQty(
              Number(stock.availableQuantity) + item.baseQuantity
            );
            const avgCost = Number(stock.avgCost);
            const newTotalValue = roundMoney(qtyAfter * avgCost);

            await tx.stock.update({
              where: { id: stock.id },
              data: {
                quantity: qtyAfter,
                availableQuantity: availAfter,
                totalValue: newTotalValue,
              },
            });

            await restoreStockBatch(
              tx,
              stock.id,
              item.baseQuantity,
              item.baseCostPrice
            );

            await tx.stockMovement.create({
              data: {
                productId: item.productId,
                warehouseId,
                movementType: "RETURN_SALE",
                quantity: item.baseQuantity,
                quantityBefore: qtyBefore,
                quantityAfter: qtyAfter,
                unitCost: item.baseCostPrice,
                totalCost: roundMoney(item.baseCostPrice * item.baseQuantity),
                referenceType: "sale_return",
                referenceId: newReturn.id,
                userId: session.user.id,
              },
            });
          }
        }
      }

      // Check if full sale is returned
      const isFullyReturned = Array.from(soldByProduct.values()).every(
        (info) => info.returnedQty + 0.001 >= info.soldQty
      );
      if (isFullyReturned) {
        await tx.sale.update({
          where: { id: originalSale.id },
          data: { status: "RETURNED" },
        });
      }

      // Update cash register returns counter
      if (openRegister) {
        await tx.cashRegister.update({
          where: { id: openRegister.id },
          data: { totalReturns: { increment: serverTotal } },
        });
      }

      // Update customer balance if original sale had credit or refund is credited
      if (
        originalSale.customerId &&
        serverTotal > 0 &&
        (originalSale.paymentMethod === "CREDIT" ||
          originalSale.paymentMethod === "MIXED" ||
          validatedData.refundMethod === "CREDIT")
      ) {
        const customer = await tx.customer.findUnique({
          where: { id: originalSale.customerId },
        });

        if (customer && Number(customer.currentBalance) > 0) {
          const currentBalance = Number(customer.currentBalance);
          const creditReduction = roundMoney(
            Math.min(serverTotal, currentBalance)
          );
          const newBalance = roundMoney(
            Math.max(0, currentBalance - creditReduction)
          );

          await tx.customer.update({
            where: { id: originalSale.customerId },
            data: { currentBalance: newBalance },
          });

          await tx.customerTransaction.create({
            data: {
              customerId: originalSale.customerId,
              type: "return",
              amount: creditReduction,
              balanceBefore: currentBalance,
              balanceAfter: newBalance,
              referenceId: newReturn.id,
            },
          });
        }
      }

      // Reverse earned loyalty points proportionally when applicable
      if (
        originalSale.customerId &&
        originalSale.loyaltyPointsEarned > 0 &&
        Number(originalSale.total) > 0 &&
        serverTotal > 0
      ) {
        const customer = await tx.customer.findUnique({
          where: { id: originalSale.customerId },
          select: { loyaltyPoints: true },
        });
        if (customer && customer.loyaltyPoints > 0) {
          const proportion = Math.min(1, serverTotal / Number(originalSale.total));
          const pointsToReverse = Math.min(
            customer.loyaltyPoints,
            Math.round(originalSale.loyaltyPointsEarned * proportion)
          );
          if (pointsToReverse > 0) {
            const updatedCust = await tx.customer.update({
              where: { id: originalSale.customerId },
              data: { loyaltyPoints: { decrement: pointsToReverse } },
              select: { loyaltyPoints: true },
            });
            await tx.loyaltyTransaction.create({
              data: {
                customerId: originalSale.customerId,
                saleId: originalSale.id,
                type: "REVERSE",
                points: -pointsToReverse,
                balanceAfter: updatedCust.loyaltyPoints,
                monetaryValue: serverTotal,
                notes: `عكس نقاط لمرتجع ${returnNumber}`,
              },
            });
          }
        }
      }

      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: "create",
          resource: "sale_return",
          resourceId: newReturn.id,
          newData: sanitizeAuditData(newReturn),
        },
      });

      return newReturn;
    });

    return NextResponse.json(saleReturn, { status: 201 });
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
          { error: "لم يتم العثور على عملية البيع" },
          { status: 404 }
        );
      }
      if (error.message === "SALE_CANCELLED") {
        return NextResponse.json(
          { error: "لا يمكن إرجاع فاتورة ملغاة" },
          { status: 400 }
        );
      }
      if (error.message === "PRODUCT_NOT_IN_SALE") {
        return NextResponse.json(
          { error: "أحد المنتجات غير موجود في الفاتورة الأصلية" },
          { status: 400 }
        );
      }
      if (error.message.startsWith("OVER_RETURN:")) {
        const [, name, remaining] = error.message.split(":");
        return NextResponse.json(
          {
            error: `الكمية المرتجعة للمنتج "${name}" تتجاوز الكمية المتاحة للإرجاع (${remaining})`,
          },
          { status: 400 }
        );
      }
    }

    console.error("Error creating sale return:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء عملية الإرجاع" },
      { status: 500 }
    );
  }
}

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
import { checkExpiryNotifications } from "@/lib/notifications";
import { z } from "zod";

const purchaseItemSchema = z.object({
  productId: z.string().min(1),
  unitId: z.string().min(1),
  quantity: z.number().positive(),
  unitCost: z.number().min(0),
  discount: z.number().min(0).default(0),
  taxRate: z.number().min(0).max(100).default(0),
  expiryDate: z.string().optional().nullable(),
  batchNumber: z.string().optional().nullable(),
});

const purchaseSchema = z.object({
  supplierId: z.string().min(1, "المورد مطلوب"),
  warehouseId: z.string().min(1, "المستودع مطلوب"),
  items: z.array(purchaseItemSchema).min(1, "يجب إضافة منتج واحد على الأقل"),
  paymentMethod: z.enum(["CASH", "CARD", "BANK_TRANSFER", "CREDIT", "MIXED"]),
  amountPaid: z.number().min(0).default(0),
  shippingCost: z.number().min(0).default(0),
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
    const supplierId = searchParams.get("supplierId");
    const warehouseId = searchParams.get("warehouseId");
    const status = searchParams.get("status");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};

    if (search) {
      where.purchaseNumber = { contains: search, mode: "insensitive" };
    }

    if (supplierId) {
      where.supplierId = supplierId;
    }

    if (warehouseId) {
      where.warehouseId = warehouseId;
    }

    if (status) {
      where.status = status;
    }

    if (startDate || endDate) {
      const dateFilter: Record<string, Date> = {};
      if (startDate) dateFilter.gte = parseStartOfDay(startDate);
      if (endDate) dateFilter.lte = parseEndOfDay(endDate);
      where.purchaseDate = dateFilter;
    }

    const [purchases, total, summary] = await Promise.all([
      prisma.purchase.findMany({
        where,
        include: {
          supplier: {
            select: { id: true, nameAr: true, name: true, code: true },
          },
          warehouse: {
            select: { id: true, nameAr: true },
          },
          user: {
            select: SAFE_USER_SELECT,
          },
        },
        orderBy: { purchaseDate: "desc" },
        skip,
        take: limit,
      }),
      prisma.purchase.count({ where }),
      prisma.purchase.aggregate({
        where,
        _sum: {
          total: true,
          amountPaid: true,
          amountDue: true,
        },
      }),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));

    return NextResponse.json({
      purchases,
      total,
      page,
      totalPages,
      pagination: { total, page, limit, totalPages },
      summary: {
        totalAmount: summary._sum.total || 0,
        totalPaid: summary._sum.amountPaid || 0,
        totalDue: summary._sum.amountDue || 0,
      },
    });
  } catch (error) {
    console.error("Error fetching purchases:", error);
    return NextResponse.json(
      { error: "فشل في جلب المشتريات" },
      { status: 500 }
    );
  }
}

// POST create new purchase
export async function POST(request: NextRequest) {
  try {
    const { session, error } = await requirePermission("purchases", "create");
    if (error) return error;

    const body = await request.json();
    const validatedData = purchaseSchema.parse(body);

    const [supplier, warehouse] = await Promise.all([
      prisma.supplier.findUnique({
        where: { id: validatedData.supplierId },
      }),
      prisma.warehouse.findUnique({
        where: { id: validatedData.warehouseId },
      }),
    ]);

    if (!supplier || !supplier.isActive) {
      return NextResponse.json(
        { error: "المورد غير موجود أو غير نشط" },
        { status: 400 }
      );
    }

    if (!warehouse || !warehouse.isActive) {
      return NextResponse.json(
        { error: "المستودع غير موجود أو غير نشط" },
        { status: 400 }
      );
    }

    const uniqueProductIds = Array.from(
      new Set(validatedData.items.map((item) => item.productId))
    );
    const uniqueUnitIds = Array.from(
      new Set(validatedData.items.map((item) => item.unitId))
    );

    const [products, units] = await Promise.all([
      prisma.product.findMany({
        where: { id: { in: uniqueProductIds } },
        include: {
          unit: true,
          productUnits: true,
        },
      }),
      prisma.unit.findMany({
        where: { id: { in: uniqueUnitIds } },
      }),
    ]);

    const productMap = new Map(products.map((p) => [p.id, p]));
    const unitMap = new Map(units.map((u) => [u.id, u]));

    let subtotal = 0;
    let totalTax = 0;
    let totalDiscount = 0;
    let hasExpiryItems = false;

    const itemsWithTotals: Array<{
      productId: string;
      unitId: string;
      quantity: number;
      baseQuantity: number;
      unitCost: number;
      baseUnitCost: number;
      discount: number;
      taxRate: number;
      taxAmount: number;
      total: number;
      expiryDate: Date | null;
      batchNumber: string | null;
    }> = [];

    for (let idx = 0; idx < validatedData.items.length; idx++) {
      const item = validatedData.items[idx];
      const product = productMap.get(item.productId);
      if (!product) {
        return NextResponse.json(
          { error: "أحد المنتجات غير موجود" },
          { status: 400 }
        );
      }
      const unit = unitMap.get(item.unitId);
      if (!unit) {
        return NextResponse.json(
          { error: `وحدة القياس غير صالحة للمنتج: ${product.nameAr}` },
          { status: 400 }
        );
      }

      const matchedPU = product.productUnits.find(
        (pu) => pu.unitId === item.unitId
      );
      let factor = 1;
      if (item.unitId === product.unitId) {
        factor = 1;
      } else if (matchedPU) {
        factor = Number(matchedPU.conversionFactor || 1) || 1;
      } else {
        const productConv = Number(product.unit?.conversionRate || 1) || 1;
        const itemConv = Number(unit.conversionRate || 1) || 1;
        factor = itemConv / productConv;
      }

      const baseQuantity = roundQty(item.quantity * factor);

      const lineSubtotal = roundMoney(item.quantity * item.unitCost);
      const lineDiscount = roundMoney(item.discount);
      if (lineDiscount > lineSubtotal) {
        return NextResponse.json(
          { error: `قيمة الخصم أكبر من قيمة الصنف للمنتج: ${product.nameAr}` },
          { status: 400 }
        );
      }

      let parsedExpiry: Date | null = null;
      if (item.expiryDate && item.expiryDate.trim()) {
        const d = new Date(item.expiryDate);
        if (isNaN(d.getTime())) {
          return NextResponse.json(
            { error: `تاريخ الصلاحية غير صالح للمنتج: ${product.nameAr}` },
            { status: 400 }
          );
        }
        parsedExpiry = d;
        hasExpiryItems = true;
      }

      const afterDiscount = roundMoney(lineSubtotal - lineDiscount);
      const lineTax = roundMoney(afterDiscount * (item.taxRate / 100));
      const lineTotal = roundMoney(afterDiscount + lineTax);
      const baseUnitCost =
        baseQuantity > 0 ? roundMoney(lineTotal / baseQuantity) : item.unitCost;

      subtotal = roundMoney(subtotal + lineSubtotal);
      totalDiscount = roundMoney(totalDiscount + lineDiscount);
      totalTax = roundMoney(totalTax + lineTax);

      itemsWithTotals.push({
        productId: item.productId,
        unitId: item.unitId,
        quantity: item.quantity,
        baseQuantity,
        unitCost: item.unitCost,
        baseUnitCost,
        discount: lineDiscount,
        taxRate: item.taxRate,
        taxAmount: lineTax,
        total: lineTotal,
        expiryDate: parsedExpiry,
        batchNumber: item.batchNumber?.trim() || null,
      });
    }

    const total = roundMoney(
      subtotal - totalDiscount + totalTax + validatedData.shippingCost
    );

    if (validatedData.amountPaid > total + 0.01) {
      return NextResponse.json(
        { error: "المبلغ المدفوع أكبر من إجمالي الفاتورة" },
        { status: 400 }
      );
    }

    const amountPaid = roundMoney(Math.min(validatedData.amountPaid, total));
    const amountDue = roundMoney(Math.max(0, total - amountPaid));
    const effectivePaymentMethod:
      | "CASH"
      | "CARD"
      | "BANK_TRANSFER"
      | "CREDIT"
      | "MIXED" =
      amountDue > 0
        ? amountPaid > 0
          ? "MIXED"
          : "CREDIT"
        : validatedData.paymentMethod;

    const purchase = await prisma.$transaction(async (tx) => {
      const dateKey = getDateKeySegment();
      const seq = await nextSequence(tx, `PUR-${dateKey}`);
      const purchaseNumber = formatDailyDocNumber("PUR", seq);

      const resolvedItems = itemsWithTotals.map((item, idx) => ({
        ...item,
        batchNumber:
          item.batchNumber ||
          (item.expiryDate
            ? `BTH-${dateKey}-${String(seq).padStart(3, "0")}-${idx + 1}`
            : null),
      }));

      const newPurchase = await tx.purchase.create({
        data: {
          purchaseNumber,
          supplierId: validatedData.supplierId,
          warehouseId: validatedData.warehouseId,
          userId: session.user.id,
          subtotal,
          discount: totalDiscount,
          taxAmount: totalTax,
          shippingCost: validatedData.shippingCost,
          total,
          paymentMethod: effectivePaymentMethod,
          amountPaid,
          amountDue,
          status: "COMPLETED",
          notes: validatedData.notes,
          items: {
            create: resolvedItems.map((item) => ({
              productId: item.productId,
              unitId: item.unitId,
              quantity: item.quantity,
              unitCost: item.unitCost,
              discount: item.discount,
              taxRate: item.taxRate,
              taxAmount: item.taxAmount,
              total: item.total,
              expiryDate: item.expiryDate,
              batchNumber: item.batchNumber,
            })),
          },
        },
        include: {
          items: true,
          supplier: true,
          warehouse: true,
        },
      });

      for (const item of resolvedItems) {
        const stock = await tx.stock.findUnique({
          where: {
            productId_warehouseId: {
              productId: item.productId,
              warehouseId: validatedData.warehouseId,
            },
          },
        });

        let stockId: string;
        if (stock) {
          stockId = stock.id;
          const oldQuantity = Number(stock.quantity);
          const newQuantity = roundQty(oldQuantity + item.baseQuantity);
          const newTotalValue = roundMoney(
            Number(stock.totalValue) + item.total
          );
          const newAvgCost =
            newQuantity > 0 ? roundMoney(newTotalValue / newQuantity) : 0;

          await tx.stock.update({
            where: { id: stock.id },
            data: {
              quantity: newQuantity,
              availableQuantity: roundQty(
                Number(stock.availableQuantity) + item.baseQuantity
              ),
              avgCost: newAvgCost,
              totalValue: newTotalValue,
            },
          });

          await tx.stockMovement.create({
            data: {
              productId: item.productId,
              warehouseId: validatedData.warehouseId,
              movementType: "PURCHASE",
              quantity: item.baseQuantity,
              quantityBefore: oldQuantity,
              quantityAfter: newQuantity,
              unitCost: item.baseUnitCost,
              totalCost: item.total,
              referenceType: "purchase",
              referenceId: newPurchase.id,
              notes: item.batchNumber ? `تشغيلة: ${item.batchNumber}` : undefined,
              userId: session.user.id,
            },
          });
        } else {
          const newStock = await tx.stock.create({
            data: {
              productId: item.productId,
              warehouseId: validatedData.warehouseId,
              quantity: item.baseQuantity,
              availableQuantity: item.baseQuantity,
              avgCost: item.baseUnitCost,
              totalValue: item.total,
            },
          });
          stockId = newStock.id;

          await tx.stockMovement.create({
            data: {
              productId: item.productId,
              warehouseId: validatedData.warehouseId,
              movementType: "PURCHASE",
              quantity: item.baseQuantity,
              quantityBefore: 0,
              quantityAfter: item.baseQuantity,
              unitCost: item.baseUnitCost,
              totalCost: item.total,
              referenceType: "purchase",
              referenceId: newPurchase.id,
              notes: item.batchNumber ? `تشغيلة: ${item.batchNumber}` : undefined,
              userId: session.user.id,
            },
          });
        }

        await tx.stockBatch.create({
          data: {
            stockId,
            batchNumber: item.batchNumber,
            expiryDate: item.expiryDate,
            quantity: item.baseQuantity,
            costPrice: item.baseUnitCost,
          },
        });
      }

      if (amountPaid > 0) {
        await tx.purchasePayment.create({
          data: {
            purchaseId: newPurchase.id,
            paymentMethod: validatedData.paymentMethod,
            amount: amountPaid,
          },
        });
      }

      if (amountDue > 0) {
        const currentSupplier = await tx.supplier.findUnique({
          where: { id: validatedData.supplierId },
        });

        if (currentSupplier) {
          const currentBalance = Number(currentSupplier.currentBalance);
          const newBalance = roundMoney(currentBalance + amountDue);
          await tx.supplier.update({
            where: { id: validatedData.supplierId },
            data: { currentBalance: newBalance },
          });

          await tx.supplierTransaction.create({
            data: {
              supplierId: validatedData.supplierId,
              type: "purchase",
              amount: amountDue,
              balanceBefore: currentBalance,
              balanceAfter: newBalance,
              referenceId: newPurchase.id,
            },
          });
        }
      }

      return newPurchase;
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "purchase",
        resourceId: purchase.id,
        newData: sanitizeAuditData(purchase),
      },
    });

    if (hasExpiryItems) {
      await checkExpiryNotifications(validatedData.warehouseId);
    }

    return NextResponse.json(purchase, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }

    console.error("Error creating purchase:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء فاتورة المشتريات" },
      { status: 500 }
    );
  }
}

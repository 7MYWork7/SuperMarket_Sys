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
import {
  getBooleanSetting,
  getNumericSetting,
  getSystemSettings,
} from "@/lib/settings";
import { evaluatePromotions, PromotionTypeValue } from "@/lib/promotions";
import { deductStockBatchesFEFO } from "@/lib/inventory-batches";
import {
  checkCreditLimitNotification,
  checkLowStockNotifications,
} from "@/lib/notifications";
import { z } from "zod";

const saleItemSchema = z.object({
  productId: z.string().min(1),
  unitId: z.string().min(1),
  quantity: z.number().positive(),
  unitPrice: z.number().min(0).optional(),
  discount: z.number().min(0).default(0),
  discountPercent: z.number().min(0).max(100).default(0),
  taxRate: z.number().min(0).max(100).default(0),
  taxAmount: z.number().min(0).default(0),
  total: z.number().min(0).optional(),
  costPrice: z.number().min(0).optional(),
});

const paymentSchema = z.object({
  paymentMethod: z.enum(["CASH", "CARD", "BANK_TRANSFER", "CREDIT"]),
  amount: z.number().min(0),
});

const saleSchema = z.object({
  customerId: z.string().optional().nullable(),
  warehouseId: z.string().optional(),
  cashRegisterId: z.string().optional(),
  items: z.array(saleItemSchema).min(1, "يجب إضافة منتج واحد على الأقل"),
  subtotal: z.number().min(0).optional(),
  discount: z.number().min(0).default(0),
  discountPercent: z.number().min(0).max(100).default(0),
  invoiceDiscount: z.number().min(0).default(0),
  invoiceDiscountPercent: z.number().min(0).max(100).default(0),
  taxAmount: z.number().min(0).default(0),
  total: z.number().min(0).optional(),
  paymentMethod: z.enum(["CASH", "CARD", "BANK_TRANSFER", "CREDIT", "MIXED"]),
  payments: z.array(paymentSchema).optional(),
  amountPaid: z.number().min(0).default(0),
  amountDue: z.number().min(0).default(0),
  redeemLoyaltyPoints: z.number().int().min(0).default(0),
  applyPromotions: z.boolean().default(true),
  notes: z.string().optional(),
});

// GET all sales
export async function GET(request: NextRequest) {
  try {
    const { error } = await requirePermission("sales", "read");
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.max(1, parseInt(searchParams.get("limit") || "20", 10));
    const search = searchParams.get("search") || "";
    const customerId = searchParams.get("customerId");
    const status = searchParams.get("status");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};

    if (search) {
      where.invoiceNumber = { contains: search, mode: "insensitive" };
    }

    if (customerId) {
      where.customerId = customerId;
    }

    if (status) {
      where.status = status;
    }

    if (startDate || endDate) {
      const dateFilter: Record<string, Date> = {};
      if (startDate) dateFilter.gte = parseStartOfDay(startDate);
      if (endDate) dateFilter.lte = parseEndOfDay(endDate);
      where.saleDate = dateFilter;
    }

    const [sales, total] = await Promise.all([
      prisma.sale.findMany({
        where,
        include: {
          customer: true,
          user: {
            select: SAFE_USER_SELECT,
          },
          warehouse: true,
          items: {
            include: {
              product: true,
              unit: true,
            },
          },
        },
        orderBy: { saleDate: "desc" },
        skip,
        take: limit,
      }),
      prisma.sale.count({ where }),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));

    return NextResponse.json({
      sales,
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
    console.error("Error fetching sales:", error);
    return NextResponse.json(
      { error: "فشل في جلب المبيعات" },
      { status: 500 }
    );
  }
}

// POST create new sale
export async function POST(request: NextRequest) {
  try {
    const { session, error } = await requirePermission("sales", "create");
    if (error) return error;

    const body = await request.json();
    const validatedData = saleSchema.parse(body);

    // Resolve and validate warehouse
    let warehouse = validatedData.warehouseId
      ? await prisma.warehouse.findUnique({
          where: { id: validatedData.warehouseId },
        })
      : await prisma.warehouse.findFirst({
          where: { isDefault: true, isActive: true },
        });

    if (!warehouse) {
      warehouse = await prisma.warehouse.findFirst({
        where: { isActive: true },
      });
    }

    if (!warehouse || !warehouse.isActive) {
      return NextResponse.json(
        { error: "المستودع غير موجود أو غير نشط" },
        { status: 400 }
      );
    }

    const warehouseId = warehouse.id;
    const now = new Date();

    const uniqueProductIds = Array.from(
      new Set(validatedData.items.map((item) => item.productId))
    );
    const uniqueUnitIds = Array.from(
      new Set(validatedData.items.map((item) => item.unitId))
    );

    const [products, units, settings, activePromotions] = await Promise.all([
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
      getSystemSettings(prisma),
      validatedData.applyPromotions !== false
        ? prisma.promotion.findMany({
            where: {
              isActive: true,
              startDate: { lte: now },
              endDate: { gte: now },
            },
            orderBy: { priority: "desc" },
          })
        : Promise.resolve([]),
    ]);

    const productMap = new Map(products.map((p) => [p.id, p]));
    const unitMap = new Map(units.map((u) => [u.id, u]));

    interface PreparedLine {
      key: string;
      productId: string;
      categoryId: string;
      unitId: string;
      quantity: number;
      baseQuantity: number;
      unitPrice: number;
      baseCostPrice: number;
      costPrice: number;
      taxRate: number;
      lineGross: number;
      itemDiscount: number;
      lineAfterItemDisc: number;
      minPrice: number;
      trackInventory: boolean;
      productNameAr: string;
    }

    const preparedLines: PreparedLine[] = [];
    let totalAfterItemDisc = 0;

    for (let i = 0; i < validatedData.items.length; i++) {
      const item = validatedData.items[i];
      const product = productMap.get(item.productId);
      if (!product || !product.isActive) {
        return NextResponse.json(
          { error: "أحد المنتجات غير موجود أو غير نشط" },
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
      let unitPrice = Number(product.sellingPrice);

      if (item.unitId === product.unitId) {
        factor = 1;
        unitPrice = roundMoney(Number(product.sellingPrice));
      } else if (matchedPU) {
        factor = Number(matchedPU.conversionFactor || 1) || 1;
        unitPrice = roundMoney(Number(matchedPU.sellingPrice));
      } else {
        const productConv = Number(product.unit?.conversionRate || 1) || 1;
        const itemConv = Number(unit.conversionRate || 1) || 1;
        factor = itemConv / productConv;
        unitPrice = roundMoney(Number(product.sellingPrice) * factor);
      }

      const baseQuantity = roundQty(item.quantity * factor);
      const baseCostPrice = Number(product.costPrice);
      const costPrice = roundMoney(baseCostPrice * factor);
      const taxRate = Number(product.taxRate);

      const lineGross = roundMoney(unitPrice * item.quantity);
      const itemDiscount =
        item.discountPercent > 0
          ? roundMoney(lineGross * (item.discountPercent / 100))
          : roundMoney(item.discount);

      if (itemDiscount < 0 || itemDiscount > lineGross) {
        return NextResponse.json(
          { error: `قيمة الخصم غير صالحة للمنتج: ${product.nameAr}` },
          { status: 400 }
        );
      }

      const lineAfterItemDisc = roundMoney(lineGross - itemDiscount);
      totalAfterItemDisc = roundMoney(totalAfterItemDisc + lineAfterItemDisc);

      preparedLines.push({
        key: String(i),
        productId: item.productId,
        categoryId: product.categoryId,
        unitId: item.unitId,
        quantity: item.quantity,
        baseQuantity,
        unitPrice,
        baseCostPrice,
        costPrice,
        taxRate,
        lineGross,
        itemDiscount,
        lineAfterItemDisc,
        minPrice: product.minPrice !== null ? Number(product.minPrice) : 0,
        trackInventory: product.trackInventory,
        productNameAr: product.nameAr,
      });
    }

    // Manual invoice-level extra discount validation & proportional distribution
    const extraInvoiceDiscount =
      validatedData.invoiceDiscountPercent > 0
        ? roundMoney(
            totalAfterItemDisc * (validatedData.invoiceDiscountPercent / 100)
          )
        : roundMoney(validatedData.invoiceDiscount);

    if (
      extraInvoiceDiscount < 0 ||
      extraInvoiceDiscount > totalAfterItemDisc + 0.01
    ) {
      return NextResponse.json(
        { error: "قيمة خصم الفاتورة غير صالحة" },
        { status: 400 }
      );
    }

    // Step 1: Allocate manual invoice discount & verify minPrice strictly against manual discounts
    let remainingManualExtra = extraInvoiceDiscount;
    const manualExtras: number[] = [];
    for (let i = 0; i < preparedLines.length; i++) {
      const line = preparedLines[i];
      let share = 0;
      if (extraInvoiceDiscount > 0 && totalAfterItemDisc > 0) {
        if (i === preparedLines.length - 1) {
          share = roundMoney(
            Math.min(remainingManualExtra, line.lineAfterItemDisc)
          );
        } else {
          share = roundMoney(
            Math.min(
              (line.lineAfterItemDisc / totalAfterItemDisc) *
                extraInvoiceDiscount,
              remainingManualExtra,
              line.lineAfterItemDisc
            )
          );
          remainingManualExtra = roundMoney(remainingManualExtra - share);
        }
      }
      manualExtras.push(share);

      const netAfterManual = roundMoney(line.lineAfterItemDisc - share);
      const effectiveBaseUnitPrice =
        line.baseQuantity > 0
          ? netAfterManual / line.baseQuantity
          : line.unitPrice;
      if (
        line.minPrice > 0 &&
        effectiveBaseUnitPrice + 0.005 < line.minPrice
      ) {
        return NextResponse.json(
          {
            error: `السعر بعد الخصم اليدوي أقل من الحد الأدنى للمنتج: ${line.productNameAr}`,
          },
          { status: 400 }
        );
      }
    }

    // Step 2: Evaluate server-side active promotions
    const promoResult = evaluatePromotions(
      preparedLines.map((l) => ({
        key: l.key,
        productId: l.productId,
        categoryId: l.categoryId,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
      })),
      activePromotions.map((p) => ({
        id: p.id,
        name: p.name,
        nameAr: p.nameAr,
        type: p.type as PromotionTypeValue,
        value: Number(p.value),
        minQuantity: Number(p.minQuantity),
        minPurchase: Number(p.minPurchase),
        maxDiscount: p.maxDiscount !== null ? Number(p.maxDiscount) : null,
        productId: p.productId,
        categoryId: p.categoryId,
        startDate: p.startDate,
        endDate: p.endDate,
        isActive: p.isActive,
        priority: p.priority,
      })),
      now
    );

    const lineNetAfterManualAndLinePromo: number[] = [];
    const appliedLinePromos: number[] = [];
    let totalAfterLinePromo = 0;

    for (let i = 0; i < preparedLines.length; i++) {
      const line = preparedLines[i];
      const remainingBeforeLinePromo = roundMoney(
        Math.max(0, line.lineAfterItemDisc - manualExtras[i])
      );
      const rawLinePromo =
        promoResult.linePromotions[line.key]?.discount || 0;
      const cappedLinePromo = roundMoney(
        Math.min(remainingBeforeLinePromo, rawLinePromo)
      );
      appliedLinePromos.push(cappedLinePromo);

      const netAfterLine = roundMoney(
        remainingBeforeLinePromo - cappedLinePromo
      );
      lineNetAfterManualAndLinePromo.push(netAfterLine);
      totalAfterLinePromo = roundMoney(totalAfterLinePromo + netAfterLine);
    }

    const appliedInvoicePromoDiscount = roundMoney(
      Math.min(promoResult.invoiceDiscount, totalAfterLinePromo)
    );

    // Pre-loyalty totals to validate loyalty redemption bounds
    let preLoyaltyTaxTotal = 0;
    let remainingPromoInv = appliedInvoicePromoDiscount;
    const preLoyaltyLineNets: number[] = [];
    for (let i = 0; i < preparedLines.length; i++) {
      const netBeforeInvPromo = lineNetAfterManualAndLinePromo[i];
      let invPromoShare = 0;
      if (appliedInvoicePromoDiscount > 0 && totalAfterLinePromo > 0) {
        if (i === preparedLines.length - 1) {
          invPromoShare = roundMoney(
            Math.min(remainingPromoInv, netBeforeInvPromo)
          );
        } else {
          invPromoShare = roundMoney(
            Math.min(
              (netBeforeInvPromo / totalAfterLinePromo) *
                appliedInvoicePromoDiscount,
              remainingPromoInv,
              netBeforeInvPromo
            )
          );
          remainingPromoInv = roundMoney(remainingPromoInv - invPromoShare);
        }
      }
      const net = roundMoney(netBeforeInvPromo - invPromoShare);
      preLoyaltyLineNets.push(net);
      preLoyaltyTaxTotal = roundMoney(
        preLoyaltyTaxTotal + net * (preparedLines[i].taxRate / 100)
      );
    }

    const totalPreLoyaltyPreTax = roundMoney(
      preLoyaltyLineNets.reduce((sum, val) => sum + val, 0)
    );
    const preLoyaltyGrandTotal = roundMoney(
      totalPreLoyaltyPreTax + preLoyaltyTaxTotal
    );

    // Step 3: Validate customer & loyalty redemption
    const customerId = validatedData.customerId || undefined;
    const enableLoyalty = getBooleanSetting(settings, "enableLoyalty", true);
    const loyaltySpendPerPoint = Math.max(
      0.01,
      getNumericSetting(settings, "loyaltySpendPerPoint", 10)
    );
    const loyaltyPointValue = Math.max(
      0,
      getNumericSetting(settings, "loyaltyPointValue", 0.25)
    );
    const loyaltyMinRedeemPoints = Math.max(
      0,
      Math.round(getNumericSetting(settings, "loyaltyMinRedeemPoints", 20))
    );
    const loyaltyMaxRedeemPercent = Math.min(
      100,
      Math.max(0, getNumericSetting(settings, "loyaltyMaxRedeemPercent", 50))
    );

    const requestedRedeemPoints = validatedData.redeemLoyaltyPoints || 0;
    let serverLoyaltyDiscount = 0;
    let serverPointsRedeemed = 0;

    if (requestedRedeemPoints > 0) {
      if (!enableLoyalty) {
        return NextResponse.json(
          { error: "برنامج نقاط الولاء غير مفعل حالياً" },
          { status: 400 }
        );
      }
      if (!customerId) {
        return NextResponse.json(
          { error: "يجب اختيار عميل لاستبدال نقاط الولاء" },
          { status: 400 }
        );
      }
      if (requestedRedeemPoints < loyaltyMinRedeemPoints) {
        return NextResponse.json(
          {
            error: `الحد الأدنى للاستبدال هو ${loyaltyMinRedeemPoints} نقطة`,
          },
          { status: 400 }
        );
      }
      const customerRecord = await prisma.customer.findUnique({
        where: { id: customerId },
      });
      if (!customerRecord || !customerRecord.isActive) {
        return NextResponse.json(
          { error: "العميل غير موجود أو غير نشط" },
          { status: 400 }
        );
      }
      if (customerRecord.loyaltyPoints < requestedRedeemPoints) {
        return NextResponse.json(
          { error: "رصيد نقاط الولاء لدى العميل غير كافٍ" },
          { status: 400 }
        );
      }

      const rawLoyaltyDiscount = roundMoney(
        requestedRedeemPoints * loyaltyPointValue
      );
      const maxAllowedDiscount = roundMoney(
        preLoyaltyGrandTotal * (loyaltyMaxRedeemPercent / 100)
      );

      if (rawLoyaltyDiscount > maxAllowedDiscount + 0.01) {
        return NextResponse.json(
          {
            error: `قيمة خصم النقاط تتجاوز الحد الأقصى المسموح (${loyaltyMaxRedeemPercent}%) من الفاتورة`,
          },
          { status: 400 }
        );
      }

      serverLoyaltyDiscount = roundMoney(
        Math.min(rawLoyaltyDiscount, totalPreLoyaltyPreTax)
      );
      serverPointsRedeemed = requestedRedeemPoints;
    }

    // Step 4: Final proportional allocation of all discounts (manual + promo + loyalty) per item before tax
    let serverSubtotal = 0;
    let serverTotalDiscount = 0;
    let serverTotalTax = 0;

    let remainingPromoInvFinal = appliedInvoicePromoDiscount;
    let remainingLoyaltyFinal = serverLoyaltyDiscount;

    const computedItems: Array<{
      productId: string;
      unitId: string;
      quantity: number;
      baseQuantity: number;
      unitPrice: number;
      discount: number;
      discountPercent: number;
      taxRate: number;
      taxAmount: number;
      total: number;
      baseCostPrice: number;
      costPrice: number;
      trackInventory: boolean;
      productNameAr: string;
    }> = [];

    for (let i = 0; i < preparedLines.length; i++) {
      const line = preparedLines[i];
      const netBeforeInvPromo = lineNetAfterManualAndLinePromo[i];
      let invPromoShare = 0;
      if (appliedInvoicePromoDiscount > 0 && totalAfterLinePromo > 0) {
        if (i === preparedLines.length - 1) {
          invPromoShare = roundMoney(
            Math.min(remainingPromoInvFinal, netBeforeInvPromo)
          );
        } else {
          invPromoShare = roundMoney(
            Math.min(
              (netBeforeInvPromo / totalAfterLinePromo) *
                appliedInvoicePromoDiscount,
              remainingPromoInvFinal,
              netBeforeInvPromo
            )
          );
          remainingPromoInvFinal = roundMoney(
            remainingPromoInvFinal - invPromoShare
          );
        }
      }

      const netAfterAllPromo = roundMoney(netBeforeInvPromo - invPromoShare);

      let loyaltyShare = 0;
      if (serverLoyaltyDiscount > 0 && totalPreLoyaltyPreTax > 0) {
        if (i === preparedLines.length - 1) {
          loyaltyShare = roundMoney(
            Math.min(remainingLoyaltyFinal, netAfterAllPromo)
          );
        } else {
          loyaltyShare = roundMoney(
            Math.min(
              (netAfterAllPromo / totalPreLoyaltyPreTax) *
                serverLoyaltyDiscount,
              remainingLoyaltyFinal,
              netAfterAllPromo
            )
          );
          remainingLoyaltyFinal = roundMoney(
            remainingLoyaltyFinal - loyaltyShare
          );
        }
      }

      const netPreTax = roundMoney(netAfterAllPromo - loyaltyShare);
      const lineDiscount = roundMoney(line.lineGross - netPreTax);
      const lineTax = roundMoney(netPreTax * (line.taxRate / 100));
      const lineTotal = roundMoney(netPreTax + lineTax);
      const effectiveDiscountPercent =
        line.lineGross > 0
          ? roundMoney((lineDiscount / line.lineGross) * 100)
          : 0;

      serverSubtotal = roundMoney(serverSubtotal + line.lineGross);
      serverTotalDiscount = roundMoney(serverTotalDiscount + lineDiscount);
      serverTotalTax = roundMoney(serverTotalTax + lineTax);

      computedItems.push({
        productId: line.productId,
        unitId: line.unitId,
        quantity: line.quantity,
        baseQuantity: line.baseQuantity,
        unitPrice: line.unitPrice,
        discount: lineDiscount,
        discountPercent: effectiveDiscountPercent,
        taxRate: line.taxRate,
        taxAmount: lineTax,
        total: lineTotal,
        baseCostPrice: line.baseCostPrice,
        costPrice: line.costPrice,
        trackInventory: line.trackInventory,
        productNameAr: line.productNameAr,
      });
    }

    const serverPromotionDiscount = roundMoney(
      appliedLinePromos.reduce((s, d) => s + d, 0) +
        appliedInvoicePromoDiscount
    );
    const serverTotal = roundMoney(
      Math.max(0, serverSubtotal - serverTotalDiscount + serverTotalTax)
    );
    const serverDiscountPercent =
      serverSubtotal > 0
        ? roundMoney((serverTotalDiscount / serverSubtotal) * 100)
        : 0;

    const loyaltyPointsEarned =
      customerId && enableLoyalty && serverTotal > 0
        ? Math.floor(serverTotal / loyaltySpendPerPoint)
        : 0;

    // Validate payments & compute authoritative amountPaid / amountDue
    const nonCreditPayments = (validatedData.payments ?? []).filter(
      (p) => p.paymentMethod !== "CREDIT" && p.amount > 0
    );
    const hasCreditPaymentMethod =
      validatedData.paymentMethod === "CREDIT" ||
      (validatedData.payments ?? []).some(
        (p) => p.paymentMethod === "CREDIT" && p.amount > 0
      );

    const rawNonCreditPaid =
      validatedData.payments && validatedData.payments.length > 0
        ? roundMoney(nonCreditPayments.reduce((sum, p) => sum + p.amount, 0))
        : validatedData.paymentMethod === "CREDIT"
          ? 0
          : roundMoney(validatedData.amountPaid);

    if (!hasCreditPaymentMethod && rawNonCreditPaid + 0.01 < serverTotal) {
      return NextResponse.json(
        { error: "المبلغ المدفوع أقل من الإجمالي المستحق" },
        { status: 400 }
      );
    }

    const serverAmountPaid = roundMoney(Math.min(rawNonCreditPaid, serverTotal));
    const serverAmountDue = roundMoney(
      Math.max(0, serverTotal - serverAmountPaid)
    );
    const effectivePaymentMethod:
      | "CASH"
      | "CARD"
      | "BANK_TRANSFER"
      | "CREDIT"
      | "MIXED" =
      serverAmountDue > 0
        ? serverAmountPaid > 0
          ? "MIXED"
          : "CREDIT"
        : nonCreditPayments.length > 1
          ? "MIXED"
          : nonCreditPayments.length === 1
            ? nonCreditPayments[0].paymentMethod
            : validatedData.paymentMethod;

    if (serverAmountDue > 0 && !customerId) {
      return NextResponse.json(
        { error: "يرجى اختيار عميل للبيع الآجل" },
        { status: 400 }
      );
    }

    // Verify customer exists & active before transaction
    if (customerId) {
      const customer = await prisma.customer.findUnique({
        where: { id: customerId },
      });

      if (!customer || !customer.isActive) {
        return NextResponse.json(
          { error: "العميل غير موجود أو غير نشط" },
          { status: 400 }
        );
      }

      if (serverAmountDue > 0) {
        const projected = Number(customer.currentBalance) + serverAmountDue;
        if (projected > Number(customer.creditLimit)) {
          return NextResponse.json(
            { error: "تجاوز الحد الائتماني للعميل" },
            { status: 400 }
          );
        }
      }
    }

    // Execute transaction with atomic stock + FEFO batches + loyalty + shift link
    const sale = await prisma.$transaction(async (tx) => {
      const dateKey = getDateKeySegment();
      const seq = await nextSequence(tx, `SALE-${dateKey}`);
      const invoiceNumber = formatDailyDocNumber("INV", seq);

      let openRegister = validatedData.cashRegisterId
        ? await tx.cashRegister.findFirst({
            where: {
              id: validatedData.cashRegisterId,
              status: "OPEN",
              closedAt: null,
            },
          })
        : await tx.cashRegister.findFirst({
            where: {
              userId: session.user.id,
              status: "OPEN",
              closedAt: null,
            },
            orderBy: { openedAt: "desc" },
          });

      const newSale = await tx.sale.create({
        data: {
          invoiceNumber,
          customerId,
          warehouseId,
          userId: session.user.id,
          cashRegisterId: openRegister?.id || null,
          subtotal: serverSubtotal,
          discount: serverTotalDiscount,
          discountPercent: serverDiscountPercent,
          promotionDiscount: serverPromotionDiscount,
          loyaltyPointsEarned,
          loyaltyPointsRedeemed: serverPointsRedeemed,
          loyaltyDiscount: serverLoyaltyDiscount,
          taxAmount: serverTotalTax,
          total: serverTotal,
          paymentMethod: effectivePaymentMethod,
          amountPaid: serverAmountPaid,
          amountDue: serverAmountDue,
          status: "COMPLETED",
          notes: validatedData.notes,
          items: {
            create: computedItems.map((item) => ({
              productId: item.productId,
              unitId: item.unitId,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              discount: item.discount,
              discountPercent: item.discountPercent,
              taxRate: item.taxRate,
              taxAmount: item.taxAmount,
              total: item.total,
              costPrice: item.costPrice,
            })),
          },
        },
        include: {
          items: {
            include: {
              unit: true,
            },
          },
          customer: true,
        },
      });

      // Atomic stock decrement + FEFO batch deduction & valuation update
      for (const item of computedItems) {
        if (!item.trackInventory) continue;

        const decResult = await tx.stock.updateMany({
          where: {
            productId: item.productId,
            warehouseId,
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

        const updatedStock = await tx.stock.findUnique({
          where: {
            productId_warehouseId: {
              productId: item.productId,
              warehouseId,
            },
          },
        });

        if (updatedStock) {
          const deductedBatches = await deductStockBatchesFEFO(
            tx,
            updatedStock.id,
            item.baseQuantity
          );

          const quantityAfter = Number(updatedStock.quantity);
          const quantityBefore = roundQty(quantityAfter + item.baseQuantity);
          const avgCost = Number(updatedStock.avgCost);
          const newTotalValue = roundMoney(Math.max(0, quantityAfter) * avgCost);

          await tx.stock.update({
            where: { id: updatedStock.id },
            data: { totalValue: newTotalValue },
          });

          const batchNote =
            deductedBatches.length > 0
              ? `FEFO: ${deductedBatches
                  .map((b) => b.batchNumber || b.batchId)
                  .join(", ")}`
              : undefined;

          await tx.stockMovement.create({
            data: {
              productId: item.productId,
              warehouseId,
              movementType: "SALE",
              quantity: -item.baseQuantity,
              quantityBefore,
              quantityAfter,
              unitCost: item.baseCostPrice,
              totalCost: roundMoney(item.baseCostPrice * item.baseQuantity),
              referenceType: "sale",
              referenceId: newSale.id,
              notes: batchNote,
              userId: session.user.id,
            },
          });
        }
      }

      if (openRegister) {
        await tx.cashRegister.update({
          where: { id: openRegister.id },
          data: { totalSales: { increment: serverTotal } },
        });
      }

      // Atomic customer credit balance update
      if (customerId && serverAmountDue > 0) {
        const customer = await tx.customer.findUnique({
          where: { id: customerId },
        });

        if (customer) {
          const currentBalance = Number(customer.currentBalance);
          const newBalance = roundMoney(currentBalance + serverAmountDue);

          if (newBalance > Number(customer.creditLimit)) {
            throw new Error("CREDIT_LIMIT_EXCEEDED");
          }

          await tx.customer.update({
            where: { id: customerId },
            data: { currentBalance: newBalance },
          });

          await tx.customerTransaction.create({
            data: {
              customerId,
              type: "sale",
              amount: serverAmountDue,
              balanceBefore: currentBalance,
              balanceAfter: newBalance,
              referenceId: newSale.id,
            },
          });
        }
      }

      // Loyalty points redemption & earning inside transaction
      if (customerId) {
        if (serverPointsRedeemed > 0) {
          const redeemDec = await tx.customer.updateMany({
            where: {
              id: customerId,
              loyaltyPoints: { gte: serverPointsRedeemed },
            },
            data: {
              loyaltyPoints: { decrement: serverPointsRedeemed },
            },
          });

          if (redeemDec.count === 0) {
            throw new Error("INSUFFICIENT_LOYALTY_POINTS");
          }

          const afterRedeemCust = await tx.customer.findUniqueOrThrow({
            where: { id: customerId },
            select: { loyaltyPoints: true },
          });

          await tx.loyaltyTransaction.create({
            data: {
              customerId,
              saleId: newSale.id,
              type: "REDEEM",
              points: -serverPointsRedeemed,
              balanceAfter: afterRedeemCust.loyaltyPoints,
              monetaryValue: serverLoyaltyDiscount,
              notes: `استبدال نقاط في فاتورة ${invoiceNumber}`,
            },
          });
        }

        if (loyaltyPointsEarned > 0 || serverTotal > 0) {
          const updatedCust = await tx.customer.update({
            where: { id: customerId },
            data: {
              ...(loyaltyPointsEarned > 0
                ? { loyaltyPoints: { increment: loyaltyPointsEarned } }
                : {}),
              totalSpent: { increment: serverTotal },
            },
            select: { loyaltyPoints: true },
          });

          if (loyaltyPointsEarned > 0) {
            await tx.loyaltyTransaction.create({
              data: {
                customerId,
                saleId: newSale.id,
                type: "EARN",
                points: loyaltyPointsEarned,
                balanceAfter: updatedCust.loyaltyPoints,
                monetaryValue: serverTotal,
                notes: `نقاط مكتسبة من فاتورة ${invoiceNumber}`,
              },
            });
          }
        }
      }

      // Payment records
      if (serverAmountPaid > 0) {
        if (nonCreditPayments.length > 0) {
          let remainingToAllocate = serverAmountPaid;
          for (const payment of nonCreditPayments) {
            if (remainingToAllocate <= 0) break;
            const allocated = roundMoney(
              Math.min(payment.amount, remainingToAllocate)
            );
            remainingToAllocate = roundMoney(remainingToAllocate - allocated);
            if (allocated > 0) {
              await tx.salePayment.create({
                data: {
                  saleId: newSale.id,
                  paymentMethod: payment.paymentMethod,
                  amount: allocated,
                },
              });
            }
          }
        } else {
          await tx.salePayment.create({
            data: {
              saleId: newSale.id,
              paymentMethod: effectivePaymentMethod,
              amount: serverAmountPaid,
            },
          });
        }
      }

      return newSale;
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "sale",
        resourceId: sale.id,
        newData: sanitizeAuditData(sale),
      },
    });

    // Post-commit alerts
    const trackedIds = computedItems
      .filter((i) => i.trackInventory)
      .map((i) => i.productId);
    if (trackedIds.length > 0) {
      await checkLowStockNotifications(trackedIds, warehouseId);
    }
    if (customerId && serverAmountDue > 0) {
      await checkCreditLimitNotification(customerId);
    }

    return NextResponse.json(sale, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }

    if (error instanceof Error) {
      if (error.message.startsWith("INSUFFICIENT_STOCK:")) {
        const name = error.message.slice("INSUFFICIENT_STOCK:".length);
        return NextResponse.json(
          { error: `المخزون غير كافٍ للمنتج: ${name}` },
          { status: 400 }
        );
      }
      if (error.message === "CREDIT_LIMIT_EXCEEDED") {
        return NextResponse.json(
          { error: "تجاوز الحد الائتماني للعميل" },
          { status: 400 }
        );
      }
      if (error.message === "INSUFFICIENT_LOYALTY_POINTS") {
        return NextResponse.json(
          { error: "رصيد نقاط الولاء لدى العميل غير كافٍ" },
          { status: 400 }
        );
      }
    }

    console.error("Error creating sale:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء عملية البيع" },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const purchaseItemSchema = z.object({
  productId: z.string().min(1),
  unitId: z.string().min(1),
  quantity: z.number().positive(),
  unitCost: z.number().positive(),
  discount: z.number().default(0),
  taxRate: z.number().default(0),
});

const purchaseSchema = z.object({
  supplierId: z.string().min(1, "المورد مطلوب"),
  warehouseId: z.string().min(1, "المستودع مطلوب"),
  items: z.array(purchaseItemSchema).min(1, "يجب إضافة منتج واحد على الأقل"),
  paymentMethod: z.enum(["CASH", "CARD", "BANK_TRANSFER", "CREDIT", "MIXED"]),
  amountPaid: z.number().default(0),
  shippingCost: z.number().default(0),
  notes: z.string().optional(),
});

async function generatePurchaseNumber(): Promise<string> {
  const now = new Date();
  const dateStr =
    now.getFullYear().toString() +
    (now.getMonth() + 1).toString().padStart(2, "0") +
    now.getDate().toString().padStart(2, "0");

  const todayStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  const todayEnd = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1
  );

  const count = await prisma.purchase.count({
    where: {
      purchaseDate: {
        gte: todayStart,
        lt: todayEnd,
      },
    },
  });

  const sequence = (count + 1).toString().padStart(3, "0");
  return `PUR-${dateStr}-${sequence}`;
}

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get("page") || "1");
    const limit = parseInt(searchParams.get("limit") || "20");
    const search = searchParams.get("search") || "";
    const supplierId = searchParams.get("supplierId");
    const warehouseId = searchParams.get("warehouseId");
    const status = searchParams.get("status");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    const skip = (page - 1) * limit;

    const where: any = {};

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
      where.purchaseDate = {};
      if (startDate) where.purchaseDate.gte = new Date(startDate);
      if (endDate) where.purchaseDate.lte = new Date(endDate);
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
            select: { id: true, fullName: true },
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

    return NextResponse.json({
      purchases,
      total,
      page,
      totalPages: Math.ceil(total / limit),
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
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const body = await request.json();
    const validatedData = purchaseSchema.parse(body);

    // Calculate line totals and aggregate
    let subtotal = 0;
    let totalTax = 0;
    let totalDiscount = 0;

    const itemsWithTotals = validatedData.items.map((item) => {
      const lineSubtotal = item.quantity * item.unitCost;
      const lineDiscount = item.discount;
      const afterDiscount = lineSubtotal - lineDiscount;
      const lineTax = afterDiscount * (item.taxRate / 100);
      const lineTotal = afterDiscount + lineTax;

      subtotal += lineSubtotal;
      totalDiscount += lineDiscount;
      totalTax += lineTax;

      return {
        ...item,
        taxAmount: lineTax,
        total: lineTotal,
      };
    });

    const total = subtotal - totalDiscount + totalTax + validatedData.shippingCost;
    const amountDue = total - validatedData.amountPaid;

    const purchaseNumber = await generatePurchaseNumber();

    const purchase = await prisma.$transaction(async (tx) => {
      // Create purchase with items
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
          paymentMethod: validatedData.paymentMethod,
          amountPaid: validatedData.amountPaid,
          amountDue,
          status: "COMPLETED",
          notes: validatedData.notes,
          items: {
            create: itemsWithTotals.map((item) => ({
              productId: item.productId,
              unitId: item.unitId,
              quantity: item.quantity,
              unitCost: item.unitCost,
              discount: item.discount,
              taxRate: item.taxRate,
              taxAmount: item.taxAmount,
              total: item.total,
            })),
          },
        },
        include: {
          items: true,
          supplier: true,
          warehouse: true,
        },
      });

      // Update stock for each item
      for (const item of itemsWithTotals) {
        const stock = await tx.stock.findUnique({
          where: {
            productId_warehouseId: {
              productId: item.productId,
              warehouseId: validatedData.warehouseId,
            },
          },
        });

        if (stock) {
          const oldQuantity = Number(stock.quantity);
          const newQuantity = oldQuantity + item.quantity;
          const newAvgCost =
            newQuantity > 0
              ? (Number(stock.totalValue) + item.total) / newQuantity
              : 0;

          await tx.stock.update({
            where: { id: stock.id },
            data: {
              quantity: newQuantity,
              availableQuantity: Number(stock.availableQuantity) + item.quantity,
              avgCost: newAvgCost,
              totalValue: Number(stock.totalValue) + item.total,
            },
          });

          await tx.stockMovement.create({
            data: {
              productId: item.productId,
              warehouseId: validatedData.warehouseId,
              movementType: "PURCHASE",
              quantity: item.quantity,
              quantityBefore: oldQuantity,
              quantityAfter: newQuantity,
              unitCost: item.unitCost,
              totalCost: item.total,
              referenceType: "purchase",
              referenceId: newPurchase.id,
              userId: session.user.id,
            },
          });
        } else {
          // Create new stock record
          const newStock = await tx.stock.create({
            data: {
              productId: item.productId,
              warehouseId: validatedData.warehouseId,
              quantity: item.quantity,
              availableQuantity: item.quantity,
              avgCost: item.unitCost,
              totalValue: item.total,
            },
          });

          await tx.stockMovement.create({
            data: {
              productId: item.productId,
              warehouseId: validatedData.warehouseId,
              movementType: "PURCHASE",
              quantity: item.quantity,
              quantityBefore: 0,
              quantityAfter: item.quantity,
              unitCost: item.unitCost,
              totalCost: item.total,
              referenceType: "purchase",
              referenceId: newPurchase.id,
              userId: session.user.id,
            },
          });
        }

        // Create stock batch
        const stockRecord = await tx.stock.findUnique({
          where: {
            productId_warehouseId: {
              productId: item.productId,
              warehouseId: validatedData.warehouseId,
            },
          },
        });

        if (stockRecord) {
          await tx.stockBatch.create({
            data: {
              stockId: stockRecord.id,
              quantity: item.quantity,
              costPrice: item.unitCost,
            },
          });
        }
      }

      // Create payment record if amount paid > 0
      if (validatedData.amountPaid > 0) {
        await tx.purchasePayment.create({
          data: {
            purchaseId: newPurchase.id,
            paymentMethod: validatedData.paymentMethod,
            amount: validatedData.amountPaid,
          },
        });
      }

      // Update supplier balance for credit purchases
      if (
        validatedData.paymentMethod === "CREDIT" &&
        amountDue > 0
      ) {
        const supplier = await tx.supplier.findUnique({
          where: { id: validatedData.supplierId },
        });

        if (supplier) {
          const newBalance = Number(supplier.currentBalance) + amountDue;
          await tx.supplier.update({
            where: { id: validatedData.supplierId },
            data: { currentBalance: newBalance },
          });

          await tx.supplierTransaction.create({
            data: {
              supplierId: validatedData.supplierId,
              type: "purchase",
              amount: total,
              balanceBefore: Number(supplier.currentBalance),
              balanceAfter: newBalance,
              referenceId: newPurchase.id,
            },
          });
        }
      }

      return newPurchase;
    });

    // Audit log
    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "purchase",
        resourceId: purchase.id,
        newData: purchase as any,
      },
    });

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

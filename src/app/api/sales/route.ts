import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const saleItemSchema = z.object({
  productId: z.string(),
  unitId: z.string(),
  quantity: z.number().positive(),
  unitPrice: z.number().positive(),
  discount: z.number().default(0),
  discountPercent: z.number().default(0),
  taxRate: z.number().default(0),
  taxAmount: z.number().default(0),
  total: z.number().positive(),
  costPrice: z.number().positive(),
});

const paymentSchema = z.object({
  paymentMethod: z.enum(["CASH", "CARD", "BANK_TRANSFER", "CREDIT"]),
  amount: z.number().positive(),
});

const saleSchema = z.object({
  customerId: z.string().optional(),
  warehouseId: z.string().optional(),
  items: z.array(saleItemSchema).min(1, "يجب إضافة منتج واحد على الأقل"),
  subtotal: z.number().positive(),
  discount: z.number().default(0),
  discountPercent: z.number().default(0),
  taxAmount: z.number().default(0),
  total: z.number().positive(),
  paymentMethod: z.enum(["CASH", "CARD", "BANK_TRANSFER", "CREDIT", "MIXED"]),
  payments: z.array(paymentSchema).optional(),
  amountPaid: z.number().default(0),
  amountDue: z.number().default(0),
  notes: z.string().optional(),
});

// GET all sales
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
    const customerId = searchParams.get("customerId");
    const status = searchParams.get("status");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    const skip = (page - 1) * limit;

    const where: any = {};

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
      where.saleDate = {};
      if (startDate) where.saleDate.gte = new Date(startDate);
      if (endDate) {
        const endDateObj = new Date(endDate);
        endDateObj.setHours(23, 59, 59, 999);
        where.saleDate.lte = endDateObj;
      }
    }

    const [sales, total] = await Promise.all([
      prisma.sale.findMany({
        where,
        include: {
          customer: true,
          user: true,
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

    return NextResponse.json({
      sales,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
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
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const hasPermission = session.user.permissions.some(
      (p) => p.resource === "sales" && p.action === "create"
    );

    if (!hasPermission) {
      return NextResponse.json(
        { error: "ليس لديك صلاحية لإنشاء مبيعات" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const validatedData = saleSchema.parse(body);

    // Get default warehouse if not provided
    let warehouseId = validatedData.warehouseId;
    if (!warehouseId) {
      const defaultWarehouse = await prisma.warehouse.findFirst({
        where: { isDefault: true },
      });
      warehouseId = defaultWarehouse?.id;
    }

    if (!warehouseId) {
      return NextResponse.json(
        { error: "لا يوجد مستودع متاح" },
        { status: 400 }
      );
    }

    // Verify stock availability
    for (const item of validatedData.items) {
      const stock = await prisma.stock.findUnique({
        where: {
          productId_warehouseId: {
            productId: item.productId,
            warehouseId: warehouseId,
          },
        },
      });

      if (!stock || Number(stock.availableQuantity) < item.quantity) {
        const product = await prisma.product.findUnique({
          where: { id: item.productId },
        });
        return NextResponse.json(
          { error: `المخزون غير كافٍ للمنتج: ${product?.nameAr}` },
          { status: 400 }
        );
      }
    }

    // Verify customer credit limit if paying with credit (including mixed payments)
    if ((validatedData.paymentMethod === "CREDIT" || validatedData.paymentMethod === "MIXED") && 
        validatedData.customerId && 
        validatedData.amountDue > 0) {
      const customer = await prisma.customer.findUnique({
        where: { id: validatedData.customerId },
      });

      if (customer) {
        const newBalance = Number(customer.currentBalance) + validatedData.amountDue;
        if (newBalance > Number(customer.creditLimit)) {
          return NextResponse.json(
            { error: "تجاوز الحد الائتماني للعميل" },
            { status: 400 }
          );
        }
      }
    }

    // Generate invoice number
    const invoiceNumber = `INV-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    // Create sale with items in a transaction
    const sale = await prisma.$transaction(async (tx) => {
      // Create sale
      const newSale = await tx.sale.create({
        data: {
          invoiceNumber,
          customerId: validatedData.customerId,
          warehouseId,
          userId: session.user.id,
          subtotal: validatedData.subtotal,
          discount: validatedData.discount,
          discountPercent: validatedData.discountPercent,
          taxAmount: validatedData.taxAmount,
          total: validatedData.total,
          paymentMethod: validatedData.paymentMethod,
          amountPaid: validatedData.amountPaid,
          amountDue: validatedData.amountDue,
          status: "COMPLETED",
          notes: validatedData.notes,
          items: {
            create: validatedData.items.map((item) => ({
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
          items: true,
          customer: true,
        },
      });

      // Update stock for each item
      for (const item of validatedData.items) {
        const stock = await tx.stock.findUnique({
          where: {
            productId_warehouseId: {
              productId: item.productId,
              warehouseId: warehouseId!,
            },
          },
        });

        if (stock) {
          const newQuantity = Number(stock.quantity) - item.quantity;
          const newAvailable = Number(stock.availableQuantity) - item.quantity;

          await tx.stock.update({
            where: { id: stock.id },
            data: {
              quantity: newQuantity,
              availableQuantity: newAvailable,
            },
          });

          // Create stock movement
          await tx.stockMovement.create({
            data: {
              productId: item.productId,
              warehouseId: warehouseId!,
              movementType: "SALE",
              quantity: -item.quantity,
              quantityBefore: Number(stock.quantity),
              quantityAfter: newQuantity,
              unitCost: item.costPrice,
              totalCost: item.costPrice * item.quantity,
              referenceType: "sale",
              referenceId: newSale.id,
              userId: session.user.id,
            },
          });
        }
      }

      // Update customer balance if credit sale
      if (validatedData.paymentMethod === "CREDIT" && validatedData.customerId) {
        const customer = await tx.customer.findUnique({
          where: { id: validatedData.customerId },
        });

        if (customer) {
          const newBalance = Number(customer.currentBalance) + validatedData.total;

          await tx.customer.update({
            where: { id: validatedData.customerId },
            data: { currentBalance: newBalance },
          });

          await tx.customerTransaction.create({
            data: {
              customerId: validatedData.customerId,
              type: "sale",
              amount: validatedData.total,
              balanceBefore: Number(customer.currentBalance),
              balanceAfter: newBalance,
              referenceId: newSale.id,
            },
          });
        }
      }

      // Create payment records (handle both single and multiple payments)
      if (validatedData.amountPaid > 0) {
        // If payments array is provided, use it
        if (validatedData.payments && validatedData.payments.length > 0) {
          for (const payment of validatedData.payments) {
            await tx.salePayment.create({
              data: {
                saleId: newSale.id,
                paymentMethod: payment.paymentMethod,
                amount: payment.amount,
              },
            });
          }
        } else {
          // Fallback to single payment for backward compatibility
          await tx.salePayment.create({
            data: {
              saleId: newSale.id,
              paymentMethod: validatedData.paymentMethod,
              amount: validatedData.amountPaid,
            },
          });
        }
      }

      return newSale;
    });

    // Create audit log
    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "sale",
        resourceId: sale.id,
        newData: sale as any,
      },
    });

    return NextResponse.json(sale, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }

    console.error("Error creating sale:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء عملية البيع" },
      { status: 500 }
    );
  }
}

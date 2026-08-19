import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const returnItemSchema = z.object({
  productId: z.string(),
  quantity: z.number().positive(),
  unitPrice: z.number().positive(),
  taxRate: z.number().default(0),
  total: z.number().positive(),
});

const saleReturnSchema = z.object({
  saleId: z.string(),
  items: z.array(returnItemSchema).min(1, "يجب إضافة منتج واحد على الأقل"),
  subtotal: z.number().positive(),
  taxAmount: z.number().default(0),
  total: z.number().positive(),
  refundMethod: z.enum(["CASH", "CARD", "BANK_TRANSFER", "CREDIT", "MIXED"]),
  notes: z.string().optional(),
});

// GET all sale returns
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get("page") || "1");
    const limit = parseInt(searchParams.get("limit") || "20");
    const search = searchParams.get("search");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    const skip = (page - 1) * limit;

    const where: any = {};

    if (search) {
      where.returnNumber = { contains: search, mode: "insensitive" };
    }

    if (startDate || endDate) {
      where.returnDate = {};
      if (startDate) where.returnDate.gte = new Date(startDate);
      if (endDate) where.returnDate.lte = new Date(endDate);
    }

    const [returns, total] = await Promise.all([
      prisma.saleReturn.findMany({
        where,
        include: {
          sale: {
            include: {
              customer: true,
              user: true,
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

    return NextResponse.json({
      returns,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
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
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const hasPermission = session.user.permissions.some(
      (p) => p.resource === "sales" && p.action === "create"
    );

    if (!hasPermission) {
      return NextResponse.json(
        { error: "ليس لديك صلاحية لإنشاء مرتجعات" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const validatedData = saleReturnSchema.parse(body);

    // Get the original sale
    const originalSale = await prisma.sale.findUnique({
      where: { id: validatedData.saleId },
      include: {
        items: true,
        customer: true,
        warehouse: true,
      },
    });

    if (!originalSale) {
      return NextResponse.json(
        { error: "لم يتم العثور على عملية البيع" },
        { status: 404 }
      );
    }

    // Generate return number
    const returnNumber = `RET-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    // Create sale return in a transaction
    const saleReturn = await prisma.$transaction(async (tx) => {
      // Create sale return
      const newReturn = await tx.saleReturn.create({
        data: {
          returnNumber,
          saleId: validatedData.saleId,
          subtotal: validatedData.subtotal,
          taxAmount: validatedData.taxAmount,
          total: validatedData.total,
          refundMethod: validatedData.refundMethod,
          notes: validatedData.notes,
          items: {
            create: validatedData.items.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              taxRate: item.taxRate,
              taxAmount: (item.quantity * item.unitPrice * item.taxRate) / 100,
              total: item.total,
            })),
          },
        },
        include: {
          items: true,
        },
      });

      // Determine warehouse to restore stock to
      let warehouseId: string | null = originalSale.warehouse?.id || null;
      if (!warehouseId) {
        const defaultWarehouse = await tx.warehouse.findFirst({
          where: { isDefault: true },
        });
        warehouseId = defaultWarehouse?.id || null;
      }

      // Update stock for each returned item
      if (warehouseId) {
        for (const item of validatedData.items) {
          const stock = await tx.stock.findUnique({
            where: {
              productId_warehouseId: {
                productId: item.productId,
                warehouseId: warehouseId,
              },
            },
          });

          if (stock) {
            const newQuantity = Number(stock.quantity) + item.quantity;
            const newAvailable = Number(stock.availableQuantity) + item.quantity;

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
                warehouseId: warehouseId,
                movementType: "RETURN_SALE",
                quantity: item.quantity,
                quantityBefore: Number(stock.quantity),
                quantityAfter: newQuantity,
                unitCost: item.unitPrice,
                totalCost: item.unitPrice * item.quantity,
                referenceType: "sale_return",
                referenceId: newReturn.id,
                userId: session.user.id,
              },
            });
          }
        }
      }

      // Update customer balance if it was a credit sale
      if (originalSale.paymentMethod === "CREDIT" && originalSale.customerId) {
        const customer = await tx.customer.findUnique({
          where: { id: originalSale.customerId },
        });

        if (customer) {
          // Reduce customer balance by the return amount
          const newBalance = Number(customer.currentBalance) - validatedData.total;

          await tx.customer.update({
            where: { id: originalSale.customerId },
            data: { currentBalance: Math.max(0, newBalance) },
          });

          await tx.customerTransaction.create({
            data: {
              customerId: originalSale.customerId,
              type: "return",
              amount: validatedData.total,
              balanceBefore: Number(customer.currentBalance),
              balanceAfter: Math.max(0, newBalance),
              referenceId: newReturn.id,
            },
          });
        }
      }

      // Create audit log
      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: "create",
          resource: "sale_return",
          resourceId: newReturn.id,
          newData: newReturn as any,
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

    console.error("Error creating sale return:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء عملية الإرجاع" },
      { status: 500 }
    );
  }
}

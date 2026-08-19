import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const purchase = await prisma.purchase.findUnique({
      where: { id: params.id },
      include: {
        supplier: true,
        warehouse: { select: { id: true, nameAr: true, name: true, code: true } },
        user: { select: { id: true, fullName: true } },
        items: {
          include: {
            product: true,
            unit: true,
          },
        },
        payments: true,
        returns: {
          include: {
            items: {
              include: {
                product: true,
              },
            },
          },
        },
      },
    });

    if (!purchase) {
      return NextResponse.json(
        { error: "فاتورة المشتريات غير موجودة" },
        { status: 404 }
      );
    }

    return NextResponse.json(purchase);
  } catch (error) {
    console.error("Error fetching purchase:", error);
    return NextResponse.json(
      { error: "فشل في جلب فاتورة المشتريات" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const purchase = await prisma.purchase.findUnique({
      where: { id: params.id },
      include: { items: true },
    });

    if (!purchase) {
      return NextResponse.json(
        { error: "فاتورة المشتريات غير موجودة" },
        { status: 404 }
      );
    }

    if (purchase.status !== "DRAFT") {
      return NextResponse.json(
        { error: "لا يمكن حذف فاتورة إلا إذا كانت مسودة" },
        { status: 400 }
      );
    }

    await prisma.$transaction(async (tx) => {
      // Reverse stock changes for each item
      for (const item of purchase.items) {
        const stock = await tx.stock.findUnique({
          where: {
            productId_warehouseId: {
              productId: item.productId,
              warehouseId: purchase.warehouseId,
            },
          },
        });

        if (stock) {
          const newQuantity = Number(stock.quantity) - Number(item.quantity);
          const newAvailable = Number(stock.availableQuantity) - Number(item.quantity);

          await tx.stock.update({
            where: { id: stock.id },
            data: {
              quantity: Math.max(0, newQuantity),
              availableQuantity: Math.max(0, newAvailable),
            },
          });

          await tx.stockMovement.create({
            data: {
              productId: item.productId,
              warehouseId: purchase.warehouseId,
              movementType: "RETURN_PURCHASE",
              quantity: -Number(item.quantity),
              quantityBefore: Number(stock.quantity),
              quantityAfter: Math.max(0, newQuantity),
              unitCost: Number(item.unitCost),
              totalCost: Number(item.unitCost) * Number(item.quantity),
              referenceType: "purchase",
              referenceId: purchase.id,
              userId: session.user.id,
            },
          });
        }
      }

      // Delete purchase (items cascade)
      await tx.purchase.delete({ where: { id: params.id } });
    });

    // Audit log
    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "delete",
        resource: "purchase",
        resourceId: params.id,
        oldData: purchase as any,
      },
    });

    return NextResponse.json({ message: "تم حذف فاتورة المشتريات بنجاح" });
  } catch (error) {
    console.error("Error deleting purchase:", error);
    return NextResponse.json(
      { error: "فشل في حذف فاتورة المشتريات" },
      { status: 500 }
    );
  }
}

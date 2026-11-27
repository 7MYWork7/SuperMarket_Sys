import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, SAFE_USER_SELECT } from "@/lib/rbac";

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { error } = await requirePermission("sales", "read");
    if (error) return error;

    const sale = await prisma.sale.findUnique({
      where: { id: params.id },
      include: {
        customer: true,
        warehouse: true,
        user: { select: SAFE_USER_SELECT },
        items: {
          include: {
            product: {
              include: { category: true, unit: true },
            },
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

    if (!sale) {
      return NextResponse.json({ error: "الفاتورة غير موجودة" }, { status: 404 });
    }

    return NextResponse.json(sale);
  } catch (error) {
    console.error("Error fetching sale:", error);
    return NextResponse.json({ error: "فشل في جلب الفاتورة" }, { status: 500 });
  }
}

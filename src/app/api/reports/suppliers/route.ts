import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { parseStartOfDay, parseEndOfDay } from "@/lib/date-utils";

export async function GET(request: NextRequest) {
  try {
    const { error } = await requirePermission("reports", "read");
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    let dateFilter = {};
    if (startDate && endDate) {
      dateFilter = {
        purchaseDate: {
          gte: parseStartOfDay(startDate),
          lte: parseEndOfDay(endDate),
        },
      };
    }

    const suppliers = await prisma.supplier.findMany({
      where: { isActive: true },
      select: {
        id: true,
        code: true,
        nameAr: true,
        phone: true,
        email: true,
        currentBalance: true,
      },
    });

    const purchasesBySupplier = await prisma.purchase.groupBy({
      by: ["supplierId"],
      where: {
        ...dateFilter,
        status: { in: ["COMPLETED", "RECEIVED"] },
      },
      _sum: {
        total: true,
        amountPaid: true,
        amountDue: true,
      },
      _count: true,
    });

    const supplierReport = suppliers.map((supplier) => {
      const purchases = purchasesBySupplier.find(
        (p) => p.supplierId === supplier.id
      );
      return {
        id: supplier.id,
        code: supplier.code,
        name: supplier.nameAr,
        phone: supplier.phone,
        email: supplier.email,
        currentBalance: Number(supplier.currentBalance),
        totalPurchases: Number(purchases?._sum.total || 0),
        totalPaid: Number(purchases?._sum.amountPaid || 0),
        totalDue: Number(purchases?._sum.amountDue || 0),
        orderCount: purchases?._count || 0,
      };
    });

    supplierReport.sort((a, b) => b.totalPurchases - a.totalPurchases);

    const totalSuppliers = suppliers.length;
    const totalBalance = suppliers.reduce(
      (sum, s) => sum + Number(s.currentBalance),
      0
    );
    const suppliersWithPendingPayments = suppliers.filter(
      (s) => Number(s.currentBalance) > 0
    ).length;

    return NextResponse.json({
      summary: {
        totalSuppliers,
        totalBalance,
        suppliersWithPendingPayments,
        topSuppliers: supplierReport.slice(0, 10),
      },
      suppliers: supplierReport,
    });
  } catch (error) {
    console.error("Error generating suppliers report:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء تقرير الموردين" },
      { status: 500 }
    );
  }
}

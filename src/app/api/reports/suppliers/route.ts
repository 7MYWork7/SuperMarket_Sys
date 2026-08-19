import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    let dateFilter = {};
    if (startDate && endDate) {
      const endDateObj = new Date(endDate);
      endDateObj.setHours(23, 59, 59, 999);
      dateFilter = {
        purchaseDate: {
          gte: new Date(startDate),
          lte: endDateObj,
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

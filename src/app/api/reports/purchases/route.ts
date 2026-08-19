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

    if (!startDate || !endDate) {
      return NextResponse.json(
        { error: "تاريخ البداية والنهاية مطلوبان" },
        { status: 400 }
      );
    }

    const endDateObj = new Date(endDate);
    endDateObj.setHours(23, 59, 59, 999);

    const where: any = {
      purchaseDate: {
        gte: new Date(startDate),
        lte: endDateObj,
      },
      status: { not: "CANCELLED" },
    };

    const [summary, purchasesBySupplier, monthlyPurchases, returnsSummary] =
      await Promise.all([
        prisma.purchase.aggregate({
          where,
          _sum: {
            total: true,
            amountPaid: true,
            amountDue: true,
          },
          _count: true,
        }),
        prisma.purchase.groupBy({
          by: ["supplierId"],
          where,
          _sum: {
            total: true,
            amountPaid: true,
            amountDue: true,
          },
          _count: true,
          orderBy: {
            _sum: {
              total: "desc",
            },
          },
        }),
        prisma.purchase.findMany({
          where,
          select: {
            purchaseDate: true,
            total: true,
          },
          orderBy: { purchaseDate: "asc" },
        }),
        prisma.purchaseReturn.aggregate({
          where: {
            returnDate: {
              gte: new Date(startDate),
              lte: endDateObj,
            },
          },
          _sum: {
            total: true,
          },
          _count: true,
        }),
      ]);

    // Get supplier names
    const supplierIds = purchasesBySupplier.map((p) => p.supplierId);
    const suppliers = await prisma.supplier.findMany({
      where: { id: { in: supplierIds } },
      select: { id: true, nameAr: true, name: true },
    });

    const purchasesBySupplierWithNames = purchasesBySupplier.map((item) => {
      const supplier = suppliers.find((s) => s.id === item.supplierId);
      return {
        supplierId: item.supplierId,
        supplierName: supplier?.nameAr || "",
        totalAmount: item._sum.total || 0,
        totalPaid: item._sum.amountPaid || 0,
        totalDue: item._sum.amountDue || 0,
        orderCount: item._count,
      };
    });

    // Group by month
    const monthlyData: { [key: string]: number } = {};
    monthlyPurchases.forEach((purchase) => {
      const date = new Date(purchase.purchaseDate);
      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      monthlyData[monthKey] =
        (monthlyData[monthKey] || 0) + Number(purchase.total);
    });

    const totalAmount = Number(summary._sum.total) || 0;
    const totalCount = summary._count;
    const totalReturns = Number(returnsSummary._sum.total) || 0;

    return NextResponse.json({
      summary: {
        totalAmount,
        totalCount,
        averageAmount: totalCount > 0 ? totalAmount / totalCount : 0,
        totalPaid: Number(summary._sum.amountPaid) || 0,
        totalDue: Number(summary._sum.amountDue) || 0,
        totalReturns,
        returnCount: returnsSummary._count,
      },
      purchasesBySupplier: purchasesBySupplierWithNames,
      monthlyPurchases: monthlyData,
    });
  } catch (error) {
    console.error("Error generating purchases report:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء تقرير المشتريات" },
      { status: 500 }
    );
  }
}

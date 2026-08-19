import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// GET customers report
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    // Get all active customers with their balances
    const customers = await prisma.customer.findMany({
      where: { isActive: true },
      select: {
        id: true,
        code: true,
        nameAr: true,
        phone: true,
        currentBalance: true,
        creditLimit: true,
      },
    });

    // Get sales by customer in date range if provided
    let dateFilter = {};
    if (startDate && endDate) {
      const endDateObj = new Date(endDate);
      endDateObj.setHours(23, 59, 59, 999);
      dateFilter = {
        saleDate: {
          gte: new Date(startDate),
          lte: endDateObj,
        },
      };
    }

    const salesByCustomer = await prisma.sale.groupBy({
      by: ["customerId"],
      where: {
        ...dateFilter,
        status: "COMPLETED",
        customerId: { not: null },
      },
      _sum: {
        total: true,
      },
      _count: true,
    });

    // Combine customer data with sales
    const customerReport = customers.map((customer) => {
      const sales = salesByCustomer.find((s) => s.customerId === customer.id);
      return {
        id: customer.id,
        code: customer.code,
        name: customer.nameAr,
        phone: customer.phone,
        currentBalance: Number(customer.currentBalance),
        creditLimit: Number(customer.creditLimit),
        totalPurchases: Number(sales?._sum.total || 0),
        orderCount: sales?._count || 0,
      };
    });

    // Sort by total purchases
    customerReport.sort((a, b) => b.totalPurchases - a.totalPurchases);

    // Calculate summary
    const totalCustomers = customers.length;
    const totalBalance = customers.reduce(
      (sum, c) => sum + Number(c.currentBalance),
      0
    );
    const customersWithBalance = customers.filter(
      (c) => Number(c.currentBalance) > 0
    ).length;

    return NextResponse.json({
      summary: {
        totalCustomers,
        totalBalance,
        customersWithBalance,
        topCustomers: customerReport.slice(0, 10),
      },
      customers: customerReport,
    });
  } catch (error) {
    console.error("Error generating customers report:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء تقرير العملاء" },
      { status: 500 }
    );
  }
}

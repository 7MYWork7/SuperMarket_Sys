import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { parseStartOfDay, parseEndOfDay } from "@/lib/date-utils";

// GET customers report
export async function GET(request: NextRequest) {
  try {
    const { error } = await requirePermission("reports", "read");
    if (error) return error;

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
      dateFilter = {
        saleDate: {
          gte: parseStartOfDay(startDate),
          lte: parseEndOfDay(endDate),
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

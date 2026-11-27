import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  requirePermission,
  hasPermission,
  SAFE_USER_SELECT,
  sanitizeAuditData,
} from "@/lib/rbac";
import { computeRegisterShiftSummary } from "@/lib/cash-register";
import { checkCashDiscrepancyNotification } from "@/lib/notifications";
import { roundMoney } from "@/lib/date-utils";
import { z } from "zod";

const closeRegisterSchema = z.object({
  closingBalance: z.number().min(0).optional(),
  actualCash: z.number().min(0).optional(),
  notes: z.string().optional(),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { error } = await requirePermission("cash_registers", "read");
    if (error) return error;

    const cashRegister = await prisma.cashRegister.findUnique({
      where: { id: params.id },
      include: {
        user: { select: SAFE_USER_SELECT },
        warehouse: { select: { id: true, nameAr: true, code: true } },
      },
    });

    if (!cashRegister) {
      return NextResponse.json({ error: "الصندوق غير موجود" }, { status: 404 });
    }

    const summary = await computeRegisterShiftSummary(
      prisma,
      cashRegister.id,
      Number(cashRegister.openingBalance)
    );

    return NextResponse.json({
      register: cashRegister,
      summary,
    });
  } catch (error) {
    console.error("Error fetching cash register:", error);
    return NextResponse.json(
      { error: "فشل في جلب بيانات الصندوق" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requirePermission(
      "cash_registers",
      "update"
    );
    if (error) return error;

    const body = await request.json();
    const validated = closeRegisterSchema.parse(body);

    const cashRegister = await prisma.cashRegister.findUnique({
      where: { id: params.id },
    });

    if (!cashRegister) {
      return NextResponse.json({ error: "الصندوق غير موجود" }, { status: 404 });
    }

    if (
      cashRegister.userId !== session.user.id &&
      !hasPermission(session, "roles", "update") &&
      session.user.role !== "Admin"
    ) {
      return NextResponse.json(
        { error: "لا يمكنك إغلاق صندوق مستخدم آخر" },
        { status: 403 }
      );
    }

    if (cashRegister.status === "CLOSED" || cashRegister.closedAt) {
      return NextResponse.json(
        { error: "الصندوق مغلق بالفعل" },
        { status: 400 }
      );
    }

    const rawActual = validated.actualCash ?? validated.closingBalance;
    if (rawActual === undefined) {
      return NextResponse.json(
        { error: "النقد الفعلي أو الرصيد الإغلاقي مطلوب" },
        { status: 400 }
      );
    }

    const actualCash = roundMoney(rawActual);
    const closingBalance = roundMoney(validated.closingBalance ?? actualCash);
    const summary = await computeRegisterShiftSummary(
      prisma,
      cashRegister.id,
      Number(cashRegister.openingBalance)
    );
    const difference = roundMoney(actualCash - summary.expectedCash);

    const closed = await prisma.cashRegister.update({
      where: { id: cashRegister.id },
      data: {
        closingBalance,
        actualCash,
        expectedCash: summary.expectedCash,
        difference,
        totalSales: summary.totalSales,
        totalReturns: summary.totalReturns,
        status: "CLOSED",
        closedAt: new Date(),
        notes: validated.notes
          ? `${cashRegister.notes ? `${cashRegister.notes}\n` : ""}${validated.notes}`
          : cashRegister.notes,
      },
      include: {
        user: { select: SAFE_USER_SELECT },
        warehouse: { select: { id: true, nameAr: true, code: true } },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "update",
        resource: "cash_register",
        resourceId: closed.id,
        oldData: sanitizeAuditData(cashRegister),
        newData: sanitizeAuditData(closed),
      },
    });

    if (Math.abs(difference) >= 0.01) {
      await checkCashDiscrepancyNotification({
        cashRegisterId: closed.id,
        registerNameAr: closed.nameAr,
        cashierName: closed.user?.fullName || session.user.fullName || "كاشير",
        difference,
        expectedCash: summary.expectedCash,
        actualCash,
      });
    }

    return NextResponse.json({
      register: closed,
      summary,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }
    console.error("Error closing cash register:", error);
    return NextResponse.json(
      { error: "فشل في إغلاق الصندوق" },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  requirePermission,
  hasPermission,
  SAFE_USER_SELECT,
  sanitizeAuditData,
} from "@/lib/rbac";
import { computeRegisterShiftSummary } from "@/lib/cash-register";
import { roundMoney } from "@/lib/date-utils";
import { nextSequence, formatDailyDocNumber } from "@/lib/sequences";
import { z } from "zod";

const openCashRegisterSchema = z.object({
  warehouseId: z.string().optional(),
  registerNumber: z.string().optional(),
  name: z.string().optional(),
  nameAr: z.string().optional(),
  openingBalance: z.number().min(0),
  notes: z.string().optional(),
});

const closeCashRegisterSchema = z.object({
  cashRegisterId: z.string().min(1),
  closingBalance: z.number().min(0).optional(),
  actualCash: z.number().min(0).optional(),
  notes: z.string().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const { error } = await requirePermission("cash_registers", "read");
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");

    const where: Record<string, unknown> = {};
    if (status === "open") where.status = "OPEN";
    if (status === "closed") where.status = "CLOSED";

    const cashRegisters = await prisma.cashRegister.findMany({
      where,
      include: {
        user: { select: SAFE_USER_SELECT },
        warehouse: { select: { id: true, nameAr: true, code: true } },
      },
      orderBy: { openedAt: "desc" },
      take: 100,
    });

    return NextResponse.json({
      registers: cashRegisters,
      cashRegisters,
    });
  } catch (error) {
    console.error("Error fetching cash registers:", error);
    return NextResponse.json(
      { error: "فشل في جلب الصناديق" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Backward-compatible close path when body.cashRegisterId is provided
    if (body.cashRegisterId) {
      const { session, error } = await requirePermission(
        "cash_registers",
        "update"
      );
      if (error) return error;

      const validated = closeCashRegisterSchema.parse(body);
      const cashRegister = await prisma.cashRegister.findUnique({
        where: { id: validated.cashRegisterId },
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
          { error: "النقد الفعلي أو رصيد الإغلاق مطلوب" },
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

      return NextResponse.json(closed);
    }

    // Open new cash register
    const { session, error } = await requirePermission(
      "cash_registers",
      "create"
    );
    if (error) return error;

    const validatedData = openCashRegisterSchema.parse(body);

    let warehouseId = validatedData.warehouseId;
    if (warehouseId) {
      const wh = await prisma.warehouse.findUnique({
        where: { id: warehouseId },
      });
      if (!wh || !wh.isActive) {
        return NextResponse.json(
          { error: "المستودع غير موجود أو غير نشط" },
          { status: 400 }
        );
      }
    } else {
      const defaultWh = await prisma.warehouse.findFirst({
        where: { isDefault: true, isActive: true },
      });
      warehouseId = defaultWh?.id;
    }

    const seq = await nextSequence(prisma, "REG");
    const registerNumber =
      validatedData.registerNumber?.trim() || formatDailyDocNumber("REG", seq);

    const existingOpen = await prisma.cashRegister.findFirst({
      where: {
        registerNumber,
        status: "OPEN",
        closedAt: null,
      },
    });

    if (existingOpen) {
      return NextResponse.json(
        { error: "يوجد صندوق مفتوح بالفعل بهذا الرقم" },
        { status: 400 }
      );
    }

    const nameAr =
      validatedData.nameAr?.trim() ||
      validatedData.name?.trim() ||
      `صندوق ${registerNumber}`;
    const name = validatedData.name?.trim() || nameAr;

    const cashRegister = await prisma.cashRegister.create({
      data: {
        registerNumber,
        name,
        nameAr,
        openingBalance: roundMoney(validatedData.openingBalance),
        userId: session.user.id,
        warehouseId: warehouseId || null,
        status: "OPEN",
        notes: validatedData.notes,
      },
      include: {
        user: { select: SAFE_USER_SELECT },
        warehouse: { select: { id: true, nameAr: true, code: true } },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "cash_register",
        resourceId: cashRegister.id,
        newData: sanitizeAuditData(cashRegister),
      },
    });

    return NextResponse.json(cashRegister, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }
    console.error("Error with cash register:", error);
    return NextResponse.json({ error: "فشل في العملية" }, { status: 500 });
  }
}

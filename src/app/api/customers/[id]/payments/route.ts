import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, sanitizeAuditData } from "@/lib/rbac";
import {
  nextSequence,
  getDateKeySegment,
  formatDailyDocNumber,
} from "@/lib/sequences";
import { roundMoney } from "@/lib/date-utils";
import { z } from "zod";

const customerPaymentSchema = z.object({
  amount: z.number().positive("المبلغ يجب أن يكون موجباً"),
  paymentMethod: z.enum(["CASH", "CARD", "BANK_TRANSFER"]).default("CASH"),
  reference: z.string().optional(),
  notes: z.string().optional(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requirePermission("customers", "update");
    if (error) return error;

    const body = await request.json();
    const validated = customerPaymentSchema.parse(body);

    const result = await prisma.$transaction(async (tx) => {
      const customer = await tx.customer.findUnique({
        where: { id: params.id },
      });

      if (!customer) {
        throw new Error("NOT_FOUND");
      }

      const currentBalance = roundMoney(Number(customer.currentBalance));
      const requestedAmount = roundMoney(validated.amount);

      if (requestedAmount > currentBalance + 0.01) {
        throw new Error("EXCEEDS_BALANCE");
      }

      const appliedAmount = roundMoney(Math.min(requestedAmount, currentBalance));
      const newBalance = roundMoney(Math.max(0, currentBalance - appliedAmount));

      const dateKey = getDateKeySegment();
      const seq = await nextSequence(tx, `RCV-${dateKey}`);
      const receiptNumber = formatDailyDocNumber("RCV", seq);

      const updatedCustomer = await tx.customer.update({
        where: { id: params.id },
        data: { currentBalance: newBalance },
      });

      const methodLabels: Record<string, string> = {
        CASH: "نقدي",
        CARD: "بطاقة",
        BANK_TRANSFER: "تحويل بنكي",
      };
      const noteParts = [
        `سند قبض رقم: ${receiptNumber} (${methodLabels[validated.paymentMethod] || validated.paymentMethod})`,
        validated.reference?.trim() ? `مرجع: ${validated.reference.trim()}` : "",
        validated.notes?.trim() || "",
      ].filter(Boolean);

      const transaction = await tx.customerTransaction.create({
        data: {
          customerId: params.id,
          type: "payment",
          amount: appliedAmount,
          balanceBefore: currentBalance,
          balanceAfter: newBalance,
          referenceId: validated.reference?.trim() || receiptNumber,
          notes: noteParts.join(" | "),
        },
      });

      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: "create",
          resource: "customer_payment",
          resourceId: transaction.id,
          oldData: sanitizeAuditData({ currentBalance }),
          newData: sanitizeAuditData({
            receiptNumber,
            transaction,
            currentBalance: newBalance,
          }),
        },
      });

      return { transaction, customer: updatedCustomer, receiptNumber };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }
    if (error instanceof Error) {
      if (error.message === "NOT_FOUND") {
        return NextResponse.json({ error: "العميل غير موجود" }, { status: 404 });
      }
      if (error.message === "EXCEEDS_BALANCE") {
        return NextResponse.json(
          { error: "المبلغ المدفوع أكبر من الرصيد المستحق على العميل" },
          { status: 400 }
        );
      }
    }
    console.error("Error recording customer payment:", error);
    return NextResponse.json(
      { error: "فشل في تسجيل سند القبض" },
      { status: 500 }
    );
  }
}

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

const supplierPaymentSchema = z.object({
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
    const { session, error } = await requirePermission("suppliers", "update");
    if (error) return error;

    const body = await request.json();
    const validated = supplierPaymentSchema.parse(body);

    const result = await prisma.$transaction(async (tx) => {
      const supplier = await tx.supplier.findUnique({
        where: { id: params.id },
      });

      if (!supplier) {
        throw new Error("NOT_FOUND");
      }

      const currentBalance = roundMoney(Number(supplier.currentBalance));
      const requestedAmount = roundMoney(validated.amount);

      if (requestedAmount > currentBalance + 0.01) {
        throw new Error("EXCEEDS_BALANCE");
      }

      const appliedAmount = roundMoney(Math.min(requestedAmount, currentBalance));
      const newBalance = roundMoney(Math.max(0, currentBalance - appliedAmount));

      const dateKey = getDateKeySegment();
      const seq = await nextSequence(tx, `PAY-${dateKey}`);
      const voucherNumber = formatDailyDocNumber("PAY", seq);

      const updatedSupplier = await tx.supplier.update({
        where: { id: params.id },
        data: { currentBalance: newBalance },
      });

      const methodLabels: Record<string, string> = {
        CASH: "نقدي",
        CARD: "بطاقة",
        BANK_TRANSFER: "تحويل بنكي",
      };
      const noteParts = [
        `سند صرف رقم: ${voucherNumber} (${methodLabels[validated.paymentMethod] || validated.paymentMethod})`,
        validated.reference?.trim() ? `مرجع: ${validated.reference.trim()}` : "",
        validated.notes?.trim() || "",
      ].filter(Boolean);

      const transaction = await tx.supplierTransaction.create({
        data: {
          supplierId: params.id,
          type: "payment",
          amount: appliedAmount,
          balanceBefore: currentBalance,
          balanceAfter: newBalance,
          referenceId: validated.reference?.trim() || voucherNumber,
          notes: noteParts.join(" | "),
        },
      });

      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: "create",
          resource: "supplier_payment",
          resourceId: transaction.id,
          oldData: sanitizeAuditData({ currentBalance }),
          newData: sanitizeAuditData({
            voucherNumber,
            transaction,
            currentBalance: newBalance,
          }),
        },
      });

      return { transaction, supplier: updatedSupplier, voucherNumber };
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
        return NextResponse.json({ error: "المورد غير موجود" }, { status: 404 });
      }
      if (error.message === "EXCEEDS_BALANCE") {
        return NextResponse.json(
          { error: "المبلغ المدفوع أكبر من الرصيد المستحق للمورد" },
          { status: 400 }
        );
      }
    }
    console.error("Error recording supplier payment:", error);
    return NextResponse.json(
      { error: "فشل في تسجيل سند الصرف" },
      { status: 500 }
    );
  }
}

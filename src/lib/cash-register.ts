import type { Prisma, PrismaClient } from "@prisma/client";
import { roundMoney } from "@/lib/date-utils";

type DbClient = PrismaClient | Prisma.TransactionClient;

export interface ShiftSummary {
  totalSales: number;
  cashSales: number;
  cardSales: number;
  bankSales: number;
  creditSales: number;
  totalReturns: number;
  cashReturns: number;
  cashExpenses: number;
  cashIncomes: number;
  expectedCash: number;
}

export async function computeRegisterShiftSummary(
  db: DbClient,
  registerId: string,
  openingBalance: number
): Promise<ShiftSummary> {
  const [
    salesAgg,
    cashPaymentsAgg,
    cardPaymentsAgg,
    bankPaymentsAgg,
    returnsAgg,
    cashReturnsAgg,
    cashExpensesAgg,
    cashIncomesAgg,
  ] = await Promise.all([
    db.sale.aggregate({
      where: { cashRegisterId: registerId, status: { in: ["COMPLETED", "RETURNED"] } },
      _sum: { total: true, amountDue: true },
    }),
    db.salePayment.aggregate({
      where: {
        sale: { cashRegisterId: registerId, status: { in: ["COMPLETED", "RETURNED"] } },
        paymentMethod: "CASH",
      },
      _sum: { amount: true },
    }),
    db.salePayment.aggregate({
      where: {
        sale: { cashRegisterId: registerId, status: { in: ["COMPLETED", "RETURNED"] } },
        paymentMethod: "CARD",
      },
      _sum: { amount: true },
    }),
    db.salePayment.aggregate({
      where: {
        sale: { cashRegisterId: registerId, status: { in: ["COMPLETED", "RETURNED"] } },
        paymentMethod: "BANK_TRANSFER",
      },
      _sum: { amount: true },
    }),
    db.saleReturn.aggregate({
      where: { cashRegisterId: registerId },
      _sum: { total: true },
    }),
    db.saleReturn.aggregate({
      where: { cashRegisterId: registerId, refundMethod: "CASH" },
      _sum: { total: true },
    }),
    db.expense.aggregate({
      where: { cashRegisterId: registerId, paymentMethod: "CASH" },
      _sum: { amount: true },
    }),
    db.income.aggregate({
      where: { cashRegisterId: registerId, paymentMethod: "CASH" },
      _sum: { amount: true },
    }),
  ]);

  const totalSales = roundMoney(Number(salesAgg._sum.total ?? 0));
  const creditSales = roundMoney(Number(salesAgg._sum.amountDue ?? 0));
  const cashSales = roundMoney(Number(cashPaymentsAgg._sum.amount ?? 0));
  const cardSales = roundMoney(Number(cardPaymentsAgg._sum.amount ?? 0));
  const bankSales = roundMoney(Number(bankPaymentsAgg._sum.amount ?? 0));
  const totalReturns = roundMoney(Number(returnsAgg._sum.total ?? 0));
  const cashReturns = roundMoney(Number(cashReturnsAgg._sum.total ?? 0));
  const cashExpenses = roundMoney(Number(cashExpensesAgg._sum.amount ?? 0));
  const cashIncomes = roundMoney(Number(cashIncomesAgg._sum.amount ?? 0));

  const expectedCash = roundMoney(
    openingBalance + cashSales - cashReturns + cashIncomes - cashExpenses
  );

  return {
    totalSales,
    cashSales,
    cardSales,
    bankSales,
    creditSales,
    totalReturns,
    cashReturns,
    cashExpenses,
    cashIncomes,
    expectedCash,
  };
}

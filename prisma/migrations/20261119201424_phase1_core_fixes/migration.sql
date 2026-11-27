-- DropIndex
DROP INDEX "CashRegister_registerNumber_key";

-- AlterTable
ALTER TABLE "CashRegister" ADD COLUMN     "warehouseId" TEXT;

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "cashRegisterId" TEXT,
ADD COLUMN     "notes" TEXT;

-- AlterTable
ALTER TABLE "Income" ADD COLUMN     "cashRegisterId" TEXT,
ADD COLUMN     "notes" TEXT;

-- AlterTable
ALTER TABLE "PurchaseReturn" ADD COLUMN     "userId" TEXT;

-- AlterTable
ALTER TABLE "SaleReturn" ADD COLUMN     "cashRegisterId" TEXT,
ADD COLUMN     "userId" TEXT;

-- AlterTable
ALTER TABLE "Unit" ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "HeldSale" (
    "id" TEXT NOT NULL,
    "holdNumber" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "customerId" TEXT,
    "warehouseId" TEXT,
    "items" JSONB NOT NULL,
    "payments" JSONB,
    "subtotal" DECIMAL(12,2) NOT NULL,
    "discount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "taxAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(12,2) NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HeldSale_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentSequence" (
    "key" TEXT NOT NULL,
    "lastValue" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DocumentSequence_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "HeldSale_holdNumber_key" ON "HeldSale"("holdNumber");

-- CreateIndex
CREATE INDEX "HeldSale_userId_idx" ON "HeldSale"("userId");

-- CreateIndex
CREATE INDEX "HeldSale_createdAt_idx" ON "HeldSale"("createdAt");

-- CreateIndex
CREATE INDEX "CashRegister_registerNumber_idx" ON "CashRegister"("registerNumber");

-- CreateIndex
CREATE INDEX "CashRegister_warehouseId_idx" ON "CashRegister"("warehouseId");

-- CreateIndex
CREATE INDEX "Expense_cashRegisterId_idx" ON "Expense"("cashRegisterId");

-- CreateIndex
CREATE INDEX "Income_cashRegisterId_idx" ON "Income"("cashRegisterId");

-- CreateIndex
CREATE INDEX "PurchaseReturn_userId_idx" ON "PurchaseReturn"("userId");

-- CreateIndex
CREATE INDEX "SaleReturn_userId_idx" ON "SaleReturn"("userId");

-- CreateIndex
CREATE INDEX "SaleReturn_cashRegisterId_idx" ON "SaleReturn"("cashRegisterId");

-- AddForeignKey
ALTER TABLE "SaleReturn" ADD CONSTRAINT "SaleReturn_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleReturn" ADD CONSTRAINT "SaleReturn_cashRegisterId_fkey" FOREIGN KEY ("cashRegisterId") REFERENCES "CashRegister"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseReturn" ADD CONSTRAINT "PurchaseReturn_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashRegister" ADD CONSTRAINT "CashRegister_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_cashRegisterId_fkey" FOREIGN KEY ("cashRegisterId") REFERENCES "CashRegister"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Income" ADD CONSTRAINT "Income_cashRegisterId_fkey" FOREIGN KEY ("cashRegisterId") REFERENCES "CashRegister"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HeldSale" ADD CONSTRAINT "HeldSale_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HeldSale" ADD CONSTRAINT "HeldSale_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

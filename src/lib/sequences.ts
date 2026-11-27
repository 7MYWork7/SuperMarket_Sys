import type { Prisma, PrismaClient } from "@prisma/client";
import { getLocalDateString } from "@/lib/date-utils";

type SqlExecutor = PrismaClient | Prisma.TransactionClient;

export async function nextSequence(
  db: SqlExecutor,
  key: string
): Promise<number> {
  const rows = await db.$queryRaw<Array<{ lastValue: number }>>`
    INSERT INTO "DocumentSequence" ("key", "lastValue", "updatedAt")
    VALUES (${key}, 1, NOW())
    ON CONFLICT ("key") DO UPDATE
      SET "lastValue" = "DocumentSequence"."lastValue" + 1,
          "updatedAt" = NOW()
    RETURNING "lastValue"
  `;
  return Number(rows[0]?.lastValue ?? 1);
}

export function getDateKeySegment(date: Date = new Date()): string {
  return getLocalDateString(date).replace(/-/g, "");
}

export function formatDailyDocNumber(
  prefix: string,
  seq: number,
  date: Date = new Date()
): string {
  const datePart = getDateKeySegment(date);
  return `${prefix}-${datePart}-${String(seq).padStart(4, "0")}`;
}

export function formatCode(prefix: string, seq: number): string {
  return `${prefix}-${String(seq).padStart(4, "0")}`;
}

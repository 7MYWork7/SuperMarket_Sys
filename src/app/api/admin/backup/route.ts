import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, SAFE_USER_SELECT } from "@/lib/rbac";
import { z } from "zod";

const execFileAsync = promisify(execFile);

const backupRequestSchema = z.object({
  format: z.enum(["sql", "json"]).default("json"),
  passphrase: z.string().optional(),
});

function findPgDumpExecutable(): string | null {
  const candidates: string[] = [];

  if (process.platform === "win32") {
    const baseDirs = [
      "C:\\Program Files\\PostgreSQL",
      "C:\\Program Files (x86)\\PostgreSQL",
    ];
    for (const baseDir of baseDirs) {
      if (fs.existsSync(baseDir)) {
        try {
          const versions = fs
            .readdirSync(baseDir)
            .sort((a, b) => Number(b) - Number(a));
          for (const ver of versions) {
            candidates.push(path.join(baseDir, ver, "bin", "pg_dump.exe"));
          }
        } catch {
          // Ignore directory scan issues
        }
      }
    }
  } else {
    candidates.push(
      "/usr/bin/pg_dump",
      "/usr/local/bin/pg_dump",
      "/opt/homebrew/bin/pg_dump"
    );
  }

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  // Try PATH entries manually
  const pathEnv = process.env.PATH || "";
  const sep = process.platform === "win32" ? ";" : ":";
  const exeName = process.platform === "win32" ? "pg_dump.exe" : "pg_dump";
  for (const dir of pathEnv.split(sep)) {
    if (!dir.trim()) continue;
    const full = path.join(dir.trim(), exeName);
    if (fs.existsSync(full)) {
      return full;
    }
  }

  return null;
}

function encryptBackupPayload(plainBuffer: Buffer, passphrase: string): Buffer {
  const magic = Buffer.from("SMBK1", "ascii"); // 5 bytes
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(passphrase, salt, 32);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([magic, salt, iv, authTag, encrypted]);
}

export async function GET() {
  try {
    const { session, error } = await requirePermission("settings", "update");
    if (error) return error;

    if (session.user.role !== "Admin") {
      return NextResponse.json(
        { error: "هذه الصلاحية مخصصة لمدير النظام فقط" },
        { status: 403 }
      );
    }

    const [
      sizeResult,
      usersCount,
      productsCount,
      salesCount,
      purchasesCount,
      customersCount,
      suppliersCount,
      recentBackups,
    ] = await Promise.all([
      prisma.$queryRaw<Array<{ size: bigint }>>`
        SELECT pg_database_size(current_database()) AS size
      `,
      prisma.user.count(),
      prisma.product.count(),
      prisma.sale.count(),
      prisma.purchase.count(),
      prisma.customer.count(),
      prisma.supplier.count(),
      prisma.auditLog.findMany({
        where: { resource: "backup" },
        include: { user: { select: SAFE_USER_SELECT } },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
    ]);

    const pgDumpAvailable = Boolean(findPgDumpExecutable());
    const dbSizeBytes = Number(sizeResult[0]?.size || 0);

    return NextResponse.json({
      databaseSizeBytes: dbSizeBytes,
      pgDumpAvailable,
      counts: {
        users: usersCount,
        products: productsCount,
        sales: salesCount,
        purchases: purchasesCount,
        customers: customersCount,
        suppliers: suppliersCount,
      },
      recentBackups,
    });
  } catch (error) {
    console.error("Error fetching backup status:", error);
    return NextResponse.json(
      { error: "فشل في جلب معلومات النسخ الاحتياطي" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, error } = await requirePermission("settings", "update");
    if (error) return error;

    if (session.user.role !== "Admin") {
      return NextResponse.json(
        { error: "هذه الصلاحية مخصصة لمدير النظام فقط" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { format, passphrase } = backupRequestSchema.parse(body);

    const trimmedPass = passphrase?.trim() || "";
    if (trimmedPass && trimmedPass.length < 8) {
      return NextResponse.json(
        { error: "كلمة مرور التشفير يجب أن لا تقل عن 8 أحرف" },
        { status: 400 }
      );
    }

    let rawBuffer: Buffer;
    let baseExtension: string;
    let contentType: string;

    if (format === "sql") {
      const pgDump = findPgDumpExecutable();
      if (!pgDump) {
        return NextResponse.json(
          { error: "أداة pg_dump غير متوفرة على الخادم؛ يمكنك استخدام صيغة JSON" },
          { status: 400 }
        );
      }

      const dbUrlStr = process.env.DATABASE_URL;
      if (!dbUrlStr) {
        return NextResponse.json(
          { error: "رابط قاعدة البيانات غير مهيأ" },
          { status: 500 }
        );
      }

      const parsedUrl = new URL(dbUrlStr);
      const dbName = parsedUrl.pathname.replace(/^\//, "");
      const args = [
        "--host",
        parsedUrl.hostname || "localhost",
        "--port",
        parsedUrl.port || "5432",
        "--username",
        decodeURIComponent(parsedUrl.username || "postgres"),
        "--dbname",
        dbName,
        "--no-owner",
        "--no-privileges",
        "--clean",
        "--if-exists",
        "--encoding=UTF8",
      ];

      const env = {
        ...process.env,
        PGPASSWORD: decodeURIComponent(parsedUrl.password || ""),
      };

      const { stdout } = await execFileAsync(pgDump, args, {
        env,
        maxBuffer: 64 * 1024 * 1024,
        encoding: "buffer",
      });

      rawBuffer = stdout;
      baseExtension = "sql";
      contentType = "application/sql; charset=utf-8";
    } else {
      const [
        roles,
        permissions,
        users,
        categories,
        brands,
        units,
        warehouses,
        products,
        productBarcodes,
        productUnits,
        stocks,
        stockBatches,
        customers,
        suppliers,
        promotions,
        sales,
        saleReturns,
        purchases,
        purchaseReturns,
        cashRegisters,
        expenseCategories,
        expenses,
        incomeCategories,
        incomes,
        systemSettings,
      ] = await Promise.all([
        prisma.role.findMany({ include: { permissions: true } }),
        prisma.permission.findMany(),
        prisma.user.findMany({
          select: {
            id: true,
            username: true,
            email: true,
            fullName: true,
            phone: true,
            isActive: true,
            lastLoginAt: true,
            roleId: true,
            createdAt: true,
            updatedAt: true,
          },
        }),
        prisma.category.findMany(),
        prisma.brand.findMany(),
        prisma.unit.findMany(),
        prisma.warehouse.findMany(),
        prisma.product.findMany(),
        prisma.productBarcode.findMany(),
        prisma.productUnit.findMany(),
        prisma.stock.findMany(),
        prisma.stockBatch.findMany(),
        prisma.customer.findMany(),
        prisma.supplier.findMany(),
        prisma.promotion.findMany(),
        prisma.sale.findMany({ include: { items: true, payments: true } }),
        prisma.saleReturn.findMany({ include: { items: true } }),
        prisma.purchase.findMany({ include: { items: true, payments: true } }),
        prisma.purchaseReturn.findMany({ include: { items: true } }),
        prisma.cashRegister.findMany(),
        prisma.expenseCategory.findMany(),
        prisma.expense.findMany(),
        prisma.incomeCategory.findMany(),
        prisma.income.findMany(),
        prisma.systemSetting.findMany(),
      ]);

      const snapshot = {
        meta: {
          version: "2.0",
          exportedAt: new Date().toISOString(),
          exportedBy: session.user.username,
        },
        data: {
          roles,
          permissions,
          users,
          categories,
          brands,
          units,
          warehouses,
          products,
          productBarcodes,
          productUnits,
          stocks,
          stockBatches,
          customers,
          suppliers,
          promotions,
          sales,
          saleReturns,
          purchases,
          purchaseReturns,
          cashRegisters,
          expenseCategories,
          expenses,
          incomeCategories,
          incomes,
          systemSettings,
        },
      };

      rawBuffer = Buffer.from(JSON.stringify(snapshot, null, 2), "utf8");
      baseExtension = "json";
      contentType = "application/json; charset=utf-8";
    }

    const encrypted = Boolean(trimmedPass);
    const payloadBuffer = encrypted
      ? encryptBackupPayload(rawBuffer, trimmedPass)
      : rawBuffer;

    const timestampTag = new Date()
      .toISOString()
      .replace(/[:.]/g, "-")
      .slice(0, 19);
    const fileName = `supermarket-backup-${timestampTag}.${baseExtension}${
      encrypted ? ".enc" : ""
    }`;

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "export",
        resource: "backup",
        resourceId: fileName,
        newData: {
          format,
          encrypted,
          sizeBytes: payloadBuffer.length,
        },
      },
    });

    return new NextResponse(new Uint8Array(payloadBuffer), {
      status: 200,
      headers: {
        "Content-Type": encrypted ? "application/octet-stream" : contentType,
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "X-Backup-Encrypted": encrypted ? "true" : "false",
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }
    console.error("Error creating database backup:", error);
    return NextResponse.json(
      { error: "فشل في إنشاء النسخة الاحتياطية" },
      { status: 500 }
    );
  }
}

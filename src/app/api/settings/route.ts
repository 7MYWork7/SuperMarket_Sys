import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, sanitizeAuditData } from "@/lib/rbac";
import { SETTINGS_DEFAULTS, getSystemSettings } from "@/lib/settings";
import { z } from "zod";

export async function GET() {
  try {
    const { error } = await requirePermission("settings", "read");
    if (error) return error;

    const settings = await getSystemSettings();
    return NextResponse.json({ settings });
  } catch (error) {
    console.error("Error fetching settings:", error);
    return NextResponse.json(
      { error: "فشل في جلب الإعدادات" },
      { status: 500 }
    );
  }
}

const settingsSchema = z.object({
  storeName: z.string().optional(),
  storeNameAr: z.string().optional(),
  storeAddress: z.string().optional(),
  storePhone: z.string().optional(),
  storeEmail: z.string().optional(),
  storeTaxNumber: z.string().optional(),
  taxRate: z.string().optional(),
  currency: z.string().optional(),
  currencySymbol: z.string().optional(),
  receiptFooter: z.string().optional(),
  enableQrInvoice: z.string().optional(),
  receiptPaperWidth: z.enum(["58", "80"]).optional(),
  receiptAutoPrint: z.string().optional(),
  receiptShowBarcode: z.string().optional(),
  receiptShowLogoText: z.string().optional(),
  cashDrawerCommand: z.string().optional(),
  lowStockThreshold: z.string().optional(),
  enableNotifications: z.string().optional(),
  enableLowStockAlerts: z.string().optional(),
  enableExpiryAlerts: z.string().optional(),
  expiryAlertDays: z.string().optional(),
  enableCreditLimitAlerts: z.string().optional(),
  enableCashDiscrepancyAlerts: z.string().optional(),
  enableWeightedBarcodes: z.string().optional(),
  weightedBarcodePrefixes: z.string().optional(),
  weightedBarcodeCodeLength: z.string().optional(),
  weightedBarcodeMode: z.enum(["WEIGHT", "PRICE"]).optional(),
  weightedBarcodeDivisor: z.string().optional(),
  enableLoyalty: z.string().optional(),
  loyaltySpendPerPoint: z.string().optional(),
  loyaltyPointValue: z.string().optional(),
  loyaltyMinRedeemPoints: z.string().optional(),
  loyaltyMaxRedeemPercent: z.string().optional(),
});

export async function PUT(request: NextRequest) {
  try {
    const { session, error } = await requirePermission("settings", "update");
    if (error) return error;

    const body = await request.json();
    const validatedData = settingsSchema.parse(body);

    const updates: Array<{
      key: string;
      value: string;
      type: string;
      description: string;
    }> = [];

    for (const [key, value] of Object.entries(validatedData)) {
      if (value !== undefined) {
        const defaults = SETTINGS_DEFAULTS[key];
        updates.push({
          key,
          value,
          type: defaults?.type || "string",
          description: defaults?.description || "",
        });
      }
    }

    await prisma.$transaction(
      updates.map((update) =>
        prisma.systemSetting.upsert({
          where: { key: update.key },
          update: {
            value: update.value,
            type: update.type,
            description: update.description,
          },
          create: {
            key: update.key,
            value: update.value,
            type: update.type,
            description: update.description,
          },
        })
      )
    );

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "update",
        resource: "settings",
        resourceId: "system",
        newData: sanitizeAuditData(validatedData),
      },
    });

    const settings = await getSystemSettings();
    return NextResponse.json({ settings, message: "تم حفظ الإعدادات بنجاح" });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }
    console.error("Error updating settings:", error);
    return NextResponse.json(
      { error: "فشل في حفظ الإعدادات" },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const SETTINGS_DEFAULTS: Record<string, { value: string; type: string; description: string }> = {
  storeName: { value: "Super Market", type: "string", description: "اسم المتجر بالإنجليزية" },
  storeNameAr: { value: "سوبر ماركت", type: "string", description: "اسم المتجر بالعربية" },
  storeAddress: { value: "", type: "string", description: "عنوان المتجر" },
  storePhone: { value: "", type: "string", description: "هاتف المتجر" },
  storeEmail: { value: "", type: "string", description: "بريد المتجر الإلكتروني" },
  taxRate: { value: "14", type: "number", description: "نسبة الضريبة%" },
  currency: { value: "EGP", type: "string", description: "العملة" },
  currencySymbol: { value: "ج.م", type: "string", description: "رمز العملة" },
  receiptFooter: { value: "شكراً لتسوقكم من متجرنا", type: "string", description: "تذييل الإيصال" },
  lowStockThreshold: { value: "10", type: "number", description: "حد التنبيه للمخزون المنخفض" },
  enableNotifications: { value: "true", type: "boolean", description: "تفعيل الإشعارات" },
  enableLowStockAlerts: { value: "true", type: "boolean", description: "تنبيهات المخزون المنخفض" },
  enableExpiryAlerts: { value: "true", type: "boolean", description: "تنبيهات انتهاء الصلاحية" },
};

async function getSettings() {
  const settings = await prisma.systemSetting.findMany();
  const result: Record<string, string> = {};

  for (const setting of settings) {
    result[setting.key] = setting.value;
  }

  for (const [key, defaults] of Object.entries(SETTINGS_DEFAULTS)) {
    if (!(key in result)) {
      result[key] = defaults.value;
    }
  }

  return result;
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const settings = await getSettings();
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
  taxRate: z.string().optional(),
  currency: z.string().optional(),
  currencySymbol: z.string().optional(),
  receiptFooter: z.string().optional(),
  lowStockThreshold: z.string().optional(),
  enableNotifications: z.string().optional(),
  enableLowStockAlerts: z.string().optional(),
  enableExpiryAlerts: z.string().optional(),
});

export async function PUT(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const body = await request.json();
    const validatedData = settingsSchema.parse(body);

    const updates: Array<{ key: string; value: string; type: string; description: string }> = [];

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
          update: { value: update.value, type: update.type, description: update.description },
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
        newData: validatedData as any,
      },
    });

    const settings = await getSettings();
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

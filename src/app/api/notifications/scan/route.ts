import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hasPermission, requireAuth } from "@/lib/rbac";
import { runNotificationScan } from "@/lib/notifications";

export async function POST() {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;

    const canScan =
      session.user.role === "Admin" ||
      hasPermission(session, "reports", "read") ||
      hasPermission(session, "inventory", "read");

    if (!canScan) {
      return NextResponse.json(
        { error: "ليس لديك صلاحية لتشغيل فحص التنبيهات" },
        { status: 403 }
      );
    }

    const { createdCount } = await runNotificationScan();
    const unreadCount = await prisma.notification.count({
      where: { userId: session.user.id, isRead: false },
    });

    return NextResponse.json({
      createdCount,
      unreadCount,
      message:
        createdCount > 0
          ? `تم توليد ${createdCount} تنبيه جديد`
          : "لا توجد تنبيهات جديدة حالياً",
    });
  } catch (error) {
    console.error("Error scanning notifications:", error);
    return NextResponse.json(
      { error: "فشل في تشغيل فحص التنبيهات" },
      { status: 500 }
    );
  }
}

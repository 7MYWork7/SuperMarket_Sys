"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Bell,
  BellOff,
  Trash2,
  CheckCheck,
  Filter,
} from "lucide-react";
import { formatDateTime } from "@/lib/utils";

interface Notification {
  id: string;
  type: string;
  title: string;
  titleAr: string;
  message: string;
  messageAr: string;
  isRead: boolean;
  data?: unknown;
  createdAt: string;
}

const TYPE_LABELS: Record<string, string> = {
  low_stock: "مخزون منخفض",
  expiry_alert: "تنبيه انتهاء صلاحية",
  credit_limit: "تنبيه حد ائتمان",
  cash_discrepancy: "فرق جرد صندوق",
  payment_due: "دفعة مستحقة",
  system: "نظام",
  info: "معلومة",
};

const TYPE_COLORS: Record<string, string> = {
  low_stock: "bg-yellow-100 text-yellow-700",
  expiry_alert: "bg-orange-100 text-orange-700",
  credit_limit: "bg-purple-100 text-purple-700",
  cash_discrepancy: "bg-red-100 text-red-700",
  payment_due: "bg-red-100 text-red-700",
  system: "bg-blue-100 text-blue-700",
  info: "bg-gray-100 text-gray-700",
};

export default function NotificationsPage() {
  const { data: session } = useSession();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [isScanning, setIsScanning] = useState(false);
  const itemsPerPage = 30;

  const fetchNotifications = async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({
        page: currentPage.toString(),
        limit: itemsPerPage.toString(),
      });
      if (filter) params.set("filter", filter);
      if (typeFilter) params.set("type", typeFilter);

      const res = await fetch(`/api/notifications?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch notifications");
      const data = await res.json();
      setNotifications(data.notifications || []);
      setTotalPages(data.totalPages || 1);
      setTotal(data.total || 0);
      setUnreadCount(data.unreadCount || 0);
    } catch (error) {
      toast.error("فشل في جلب الإشعارات");
      console.error("Error fetching notifications:", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (session) fetchNotifications();
  }, [session, currentPage, filter, typeFilter]);

  const handleScanNow = async () => {
    setIsScanning(true);
    try {
      const res = await fetch("/api/notifications/scan", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل تشغيل الفحص");
      toast.success(data.message || "تم فحص التنبيهات");
      window.dispatchEvent(new Event("notifications-updated"));
      fetchNotifications();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في تشغيل الفحص");
    } finally {
      setIsScanning(false);
    }
  };

  const markAsRead = async (id: string) => {
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId: id }),
      });

      if (!res.ok) throw new Error("Failed to mark as read");

      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      window.dispatchEvent(new Event("notifications-updated"));
    } catch (error) {
      toast.error("فشل في تحديث الإشعار");
    }
  };

  const markAllAsRead = async () => {
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });

      if (!res.ok) throw new Error("Failed to mark all as read");

      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      window.dispatchEvent(new Event("notifications-updated"));
      toast.success("تم تعليم جميع الإشعارات كمقروءة");
    } catch (error) {
      toast.error("فشل في تحديث الإشعارات");
    }
  };

  const deleteNotification = async (id: string) => {
    try {
      const res = await fetch(`/api/notifications?id=${id}`, {
        method: "DELETE",
      });

      if (!res.ok) throw new Error("Failed to delete notification");

      setNotifications((prev) => prev.filter((n) => n.id !== id));
      setTotal((prev) => prev - 1);
      window.dispatchEvent(new Event("notifications-updated"));
      toast.success("تم حذف الإشعار");
    } catch (error) {
      toast.error("فشل في حذف الإشعار");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-3">
            الإشعارات
            {unreadCount > 0 && (
              <span className="flex items-center justify-center w-7 h-7 bg-red-500 text-white text-xs font-bold rounded-full">
                {unreadCount}
              </span>
            )}
          </h1>
          <p className="text-muted-foreground">إدارة الإشعارات والتنبيهات</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleScanNow}
            disabled={isScanning}
            className="flex items-center gap-2 px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors disabled:opacity-50"
          >
            <Bell className="w-4 h-4" />
            {isScanning ? "جاري الفحص..." : "فحص التنبيهات الآن"}
          </button>
          {unreadCount > 0 && (
            <button
              onClick={markAllAsRead}
              className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
            >
              <CheckCheck className="w-4 h-4" />
              تعليم الكل كمقروء
            </button>
          )}
          <button
            onClick={fetchNotifications}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            تحديث
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-card rounded-xl p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">إجمالي الإشعارات</p>
              <p className="text-2xl font-bold text-foreground">{total}</p>
            </div>
            <div className="p-3 bg-primary/10 rounded-lg">
              <Bell className="w-6 h-6 text-primary" />
            </div>
          </div>
        </div>
        <div className="bg-card rounded-xl p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">غير مقروءة</p>
              <p className="text-2xl font-bold text-orange-600">{unreadCount}</p>
            </div>
            <div className="p-3 bg-orange-100 rounded-lg">
              <Bell className="w-6 h-6 text-orange-600" />
            </div>
          </div>
        </div>
        <div className="bg-card rounded-xl p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">مقروءة</p>
              <p className="text-2xl font-bold text-green-600">
                {total - unreadCount}
              </p>
            </div>
            <div className="p-3 bg-green-100 rounded-lg">
              <BellOff className="w-6 h-6 text-green-600" />
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-card rounded-xl p-4 shadow-sm">
        <div className="flex items-center gap-4">
          <Filter className="w-4 h-4 text-muted-foreground" />
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setFilter("");
                setCurrentPage(1);
              }}
              className={`px-4 py-2 rounded-lg text-sm transition-colors ${
                filter === ""
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-muted"
              }`}
            >
              الكل
            </button>
            <button
              onClick={() => {
                setFilter("unread");
                setCurrentPage(1);
              }}
              className={`px-4 py-2 rounded-lg text-sm transition-colors ${
                filter === "unread"
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-muted"
              }`}
            >
              غير مقروء
            </button>
            <button
              onClick={() => {
                setFilter("read");
                setCurrentPage(1);
              }}
              className={`px-4 py-2 rounded-lg text-sm transition-colors ${
                filter === "read"
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-muted"
              }`}
            >
              مقروء
            </button>
          </div>
          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="mr-auto px-3 py-1.5 border rounded-lg text-sm bg-background"
          >
            <option value="">جميع الأنواع</option>
            <option value="low_stock">مخزون منخفض</option>
            <option value="expiry_alert">تنبيه انتهاء صلاحية</option>
            <option value="credit_limit">تنبيه حد ائتمان</option>
            <option value="cash_discrepancy">فرق جرد صندوق</option>
          </select>
        </div>
      </div>

      {/* Notifications List */}
      <div className="space-y-3">
        {isLoading ? (
          <div className="bg-card rounded-xl p-8 shadow-sm text-center">
            <RefreshCw className="w-5 h-5 animate-spin mx-auto" />
            <p className="text-muted-foreground mt-2">جاري التحميل...</p>
          </div>
        ) : notifications.length === 0 ? (
          <div className="bg-card rounded-xl p-8 shadow-sm text-center">
            <BellOff className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
            <p className="text-muted-foreground">لا توجد إشعارات</p>
          </div>
        ) : (
          notifications.map((notification) => (
            <div
              key={notification.id}
              className={`bg-card rounded-xl shadow-sm border transition-colors ${
                !notification.isRead
                  ? "border-primary/30 bg-primary/5"
                  : "border-transparent"
              }`}
            >
              <div className="p-4 flex items-start gap-4">
                <div
                  className={`p-2 rounded-lg shrink-0 ${
                    !notification.isRead ? "bg-primary/10" : "bg-muted"
                  }`}
                >
                  <Bell
                    className={`w-5 h-5 ${
                      !notification.isRead
                        ? "text-primary"
                        : "text-muted-foreground"
                    }`}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h3
                      className={`font-semibold text-sm ${
                        !notification.isRead ? "text-foreground" : "text-muted-foreground"
                      }`}
                    >
                      {notification.titleAr || notification.title}
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                        TYPE_COLORS[notification.type] || TYPE_COLORS.info
                      }`}
                    >
                      {TYPE_LABELS[notification.type] || notification.type}
                    </span>
                    {!notification.isRead && (
                      <span className="w-2 h-2 bg-primary rounded-full shrink-0" />
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground mb-2">
                    {notification.messageAr || notification.message}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(notification.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {!notification.isRead && (
                    <button
                      onClick={() => markAsRead(notification.id)}
                      className="p-2 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-lg transition-colors"
                      title="تعليم كمقروء"
                    >
                      <CheckCheck className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    onClick={() => deleteNotification(notification.id)}
                    className="p-2 text-muted-foreground hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    title="حذف"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="p-2 border rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-muted transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="px-4 py-2">
              صفحة {currentPage} من {totalPages}
            </span>
            <button
              onClick={() =>
                setCurrentPage((p) => Math.min(totalPages, p + 1))
              }
              disabled={currentPage >= totalPages}
              className="p-2 border rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-muted transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

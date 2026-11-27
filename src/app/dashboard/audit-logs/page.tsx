"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Shield,
  Filter,
  Search,
} from "lucide-react";
import { formatDateTime } from "@/lib/utils";

interface AuditLog {
  id: string;
  action: string;
  resource: string;
  resourceId: string;
  oldData?: unknown;
  newData?: unknown;
  ipAddress?: string;
  createdAt: string;
  user: {
    id: string;
    username: string;
    fullName: string;
  };
}

interface User {
  id: string;
  username: string;
  fullName: string;
}

const ACTION_LABELS: Record<string, string> = {
  create: "إنشاء",
  update: "تحديث",
  delete: "حذف",
};

const RESOURCE_LABELS: Record<string, string> = {
  user: "مستخدم",
  product: "منتج",
  sale: "مبيعة",
  purchase: "شراء",
  category: "تصنيف",
  brand: "علامة تجارية",
  unit: "وحدة",
  customer: "عميل",
  supplier: "مورد",
  expense: "مصروف",
  income: "دخل",
  warehouse: "مستودع",
  settings: "إعدادات",
  cashRegister: "صندوق نقدية",
  stock: "مخزون",
};

const ACTION_COLORS: Record<string, string> = {
  create: "bg-green-100 text-green-700",
  update: "bg-blue-100 text-blue-700",
  delete: "bg-red-100 text-red-700",
};

export default function AuditLogsPage() {
  const { data: session } = useSession();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [userFilter, setUserFilter] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [resourceFilter, setResourceFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [showFilters, setShowFilters] = useState(false);

  const [expandedRow, setExpandedRow] = useState<string | null>(null);

  const fetchLogs = async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({
        page: currentPage.toString(),
        limit: "50",
      });
      if (userFilter) params.set("userId", userFilter);
      if (actionFilter) params.set("action", actionFilter);
      if (resourceFilter) params.set("resource", resourceFilter);
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);

      const res = await fetch(`/api/audit-logs?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch audit logs");
      const data = await res.json();
      setLogs(data.logs || []);
      setTotalPages(data.totalPages || 1);
      setTotal(data.total || 0);
    } catch (error) {
      toast.error("فشل في جلب سجلات التدقيق");
      console.error("Error fetching audit logs:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchUsers = async () => {
    try {
      const res = await fetch("/api/users?limit=200");
      if (!res.ok) throw new Error("Failed to fetch users");
      const data = await res.json();
      setUsers(
        (data.users || []).map((u: { id: string; username: string; fullName: string }) => ({
          id: u.id,
          username: u.username,
          fullName: u.fullName,
        }))
      );
    } catch (error) {
      console.error("Error fetching users:", error);
    }
  };

  useEffect(() => {
    if (session) {
      fetchLogs();
    }
  }, [session, currentPage, userFilter, actionFilter, resourceFilter, startDate, endDate]);

  useEffect(() => {
    if (session) fetchUsers();
  }, [session]);

  const resetFilters = () => {
    setUserFilter("");
    setActionFilter("");
    setResourceFilter("");
    setStartDate("");
    setEndDate("");
    setCurrentPage(1);
  };

  const uniqueResources = [...new Set(logs.map((l) => l.resource))];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">سجلات التدقيق</h1>
          <p className="text-muted-foreground">تتبع جميع العمليات في النظام</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowFilters(!showFilters)}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted transition-colors"
          >
            <Filter className="w-4 h-4" />
            تصفية
          </button>
          <button
            onClick={fetchLogs}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            تحديث
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="bg-card rounded-xl p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">
              إجمالي السجلات: {total}
            </p>
            <p className="text-2xl font-bold text-foreground">
              {total} سجل تدقيق
            </p>
          </div>
          <div className="p-3 bg-primary/10 rounded-lg">
            <Shield className="w-6 h-6 text-primary" />
          </div>
        </div>
      </div>

      {/* Filters */}
      {showFilters && (
        <div className="bg-card rounded-xl p-6 shadow-sm border">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">التصفية</h2>
            <button
              onClick={resetFilters}
              className="text-sm text-primary hover:underline"
            >
              مسح التصفية
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">المستخدم</label>
              <select
                value={userFilter}
                onChange={(e) => {
                  setUserFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">جميع المستخدمين</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">الإجراء</label>
              <select
                value={actionFilter}
                onChange={(e) => {
                  setActionFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">جميع الإجراءات</option>
                <option value="create">إنشاء</option>
                <option value="update">تحديث</option>
                <option value="delete">حذف</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">الكيان</label>
              <select
                value={resourceFilter}
                onChange={(e) => {
                  setResourceFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">جميع الكيانات</option>
                {uniqueResources.map((r) => (
                  <option key={r} value={r}>
                    {RESOURCE_LABELS[r] || r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">من تاريخ</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">إلى تاريخ</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          </div>
        </div>
      )}

      {/* Audit Logs Table */}
      <div className="bg-card rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-muted">
              <tr>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  التاريخ والوقت
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  المستخدم
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  الإجراء
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  الكيان
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  معرف المورد
                </th>
                <th className="px-4 py-3 text-right text-sm font-semibold">
                  التفاصيل
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="w-5 h-5 animate-spin" />
                      جاري التحميل...
                    </div>
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-muted-foreground"
                  >
                    لا توجد سجلات تدقيق
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr
                    key={log.id}
                    className="border-t hover:bg-muted/50 transition-colors"
                  >
                    <td className="px-4 py-3 text-sm">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div>
                        <p className="font-medium text-sm">{log.user.fullName}</p>
                        <p className="text-xs text-muted-foreground">
                          @{log.user.username}
                        </p>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-1 rounded-full text-xs font-medium ${
                          ACTION_COLORS[log.action] || "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {ACTION_LABELS[log.action] || log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-1 bg-muted rounded-full text-xs font-medium">
                        {RESOURCE_LABELS[log.resource] || log.resource}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground font-mono">
                      {log.resourceId.substring(0, 8)}...
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() =>
                          setExpandedRow(
                            expandedRow === log.id ? null : log.id
                          )
                        }
                        className="text-primary text-sm hover:underline"
                      >
                        {expandedRow === log.id ? "إخفاء" : "عرض"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Expanded row details */}
        {expandedRow &&
          logs
            .filter((l) => l.id === expandedRow)
            .map((log) => (
              <div
                key={`detail-${log.id}`}
                className="border-t p-4 bg-muted/30"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {log.oldData != null && (
                    <div>
                      <h4 className="text-sm font-semibold mb-2 text-muted-foreground">
                        البيانات القديمة
                      </h4>
                      <pre className="text-xs bg-card p-3 rounded-lg overflow-auto max-h-48 border">
                        {JSON.stringify(log.oldData as Record<string, unknown>, null, 2)}
                      </pre>
                    </div>
                  )}
                  {log.newData != null && (
                    <div>
                      <h4 className="text-sm font-semibold mb-2 text-muted-foreground">
                        البيانات الجديدة
                      </h4>
                      <pre className="text-xs bg-card p-3 rounded-lg overflow-auto max-h-48 border">
                        {JSON.stringify(log.newData as Record<string, unknown>, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
                {log.ipAddress && (
                  <p className="text-xs text-muted-foreground mt-2">
                    عنوان IP: {log.ipAddress}
                  </p>
                )}
              </div>
            ))}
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
          <span className="text-sm text-muted-foreground">
            عرض {logs.length} من {total} سجل
          </span>
        </div>
      )}
    </div>
  );
}

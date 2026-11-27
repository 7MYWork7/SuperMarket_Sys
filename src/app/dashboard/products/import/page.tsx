"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowRight,
  Download,
  Upload,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { formatCurrency } from "@/lib/utils";

interface PreviewRow {
  rowNumber: number;
  sku: string;
  nameAr: string;
  barcode: string | null;
  categoryName: string;
  unitName: string;
  costPrice: number;
  sellingPrice: number;
  initialStock: number;
  status: "new" | "update" | "error";
  errors: string[];
}

interface PreviewResponse {
  mode: "preview";
  summary: {
    total: number;
    validNew: number;
    validUpdate: number;
    errors: number;
  };
  rows: PreviewRow[];
}

export default function ProductImportPage() {
  const { data: session } = useSession();
  const [file, setFile] = useState<File | null>(null);
  const [warehouses, setWarehouses] = useState<
    Array<{ id: string; nameAr: string; isDefault: boolean }>
  >([]);
  const [warehouseId, setWarehouseId] = useState("");
  const [updateExisting, setUpdateExisting] = useState(false);
  const [autoCreateMissing, setAutoCreateMissing] = useState(true);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [commitSummary, setCommitSummary] = useState<{
    createdCount: number;
    updatedCount: number;
    errorsCount: number;
  } | null>(null);

  useEffect(() => {
    if (!session) return;
    fetch("/api/warehouses")
      .then((r) => r.json())
      .then((d) => {
        const list = d.warehouses || [];
        setWarehouses(list);
        const def = list.find((w: any) => w.isDefault) || list[0];
        if (def) setWarehouseId(def.id);
      })
      .catch(() => {});
  }, [session]);

  const handleDownloadTemplate = async () => {
    try {
      const res = await fetch("/api/products/import");
      if (!res.ok) throw new Error("فشل تنزيل القالب");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "products-import-template.xlsx";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("تم تنزيل قالب Excel بنجاح");
    } catch {
      toast.error("فشل في تنزيل قالب الاستيراد");
    }
  };

  const runImportRequest = async (action: "preview" | "commit") => {
    if (!file) {
      toast.error("يرجى اختيار ملف Excel أو CSV أولاً");
      return;
    }

    if (action === "preview") {
      setIsPreviewing(true);
      setCommitSummary(null);
    } else {
      setIsCommitting(true);
    }

    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("action", action);
      fd.append("warehouseId", warehouseId);
      fd.append("updateExisting", String(updateExisting));
      fd.append("autoCreateMissing", String(autoCreateMissing));

      const res = await fetch("/api/products/import", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "فشل معالجة الملف");
      }

      if (action === "preview") {
        setPreview(data);
        toast.success(`تم فحص ${data.summary.total} صف`);
      } else {
        setCommitSummary({
          createdCount: data.createdCount,
          updatedCount: data.updatedCount,
          errorsCount: data.errorsCount,
        });
        toast.success(
          `تم الاستيراد: ${data.createdCount} منتج جديد، ${data.updatedCount} محدث`
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في الاستيراد");
    } finally {
      setIsPreviewing(false);
      setIsCommitting(false);
    }
  };

  const validCount = preview
    ? preview.summary.validNew + preview.summary.validUpdate
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link
            href="/dashboard/products"
            className="p-2 border rounded-lg hover:bg-muted"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              الاستيراد الجماعي للمنتجات (Excel / CSV)
            </h1>
            <p className="text-muted-foreground">
              رفع قائمة المنتجات والأرصدة الافتتاحية دفعة واحدة مع معاينة الأخطاء قبل الحفظ
            </p>
          </div>
        </div>
        <button
          onClick={handleDownloadTemplate}
          className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted text-sm"
        >
          <Download className="w-4 h-4" />
          تنزيل قالب Excel جاهز
        </button>
      </div>

      {/* Upload & Options */}
      <div className="bg-card rounded-xl p-6 shadow-sm space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">
              ملف المنتجات (.xlsx أو .csv)
            </label>
            <input
              type="file"
              accept=".xlsx,.csv"
              onChange={(e) => {
                setFile(e.target.files?.[0] || null);
                setPreview(null);
                setCommitSummary(null);
              }}
              className="w-full px-3 py-2 border rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">
              المستودع للأرصدة الافتتاحية
            </label>
            <select
              value={warehouseId}
              onChange={(e) => setWarehouseId(e.target.value)}
              className="w-full px-3 py-2 border rounded-lg text-sm"
            >
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.nameAr}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-6 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={updateExisting}
              onChange={(e) => setUpdateExisting(e.target.checked)}
            />
            تحديث المنتجات الموجودة إذا تطابق رمز المنتج (SKU)
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={autoCreateMissing}
              onChange={(e) => setAutoCreateMissing(e.target.checked)}
            />
            إنشاء الفئات والعلامات والوحدات غير الموجودة تلقائياً
          </label>
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          <button
            onClick={() => runImportRequest("preview")}
            disabled={!file || isPreviewing}
            className="flex items-center gap-2 px-5 py-2 bg-secondary hover:bg-secondary/80 rounded-lg text-sm font-medium disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isPreviewing ? "animate-spin" : ""}`} />
            {isPreviewing ? "جاري الفحص..." : "فحص ومعاينة الملف"}
          </button>

          {preview && validCount > 0 && (
            <button
              onClick={() => runImportRequest("commit")}
              disabled={isCommitting}
              className="flex items-center gap-2 px-5 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 text-sm font-medium disabled:opacity-50"
            >
              <Upload className="w-4 h-4" />
              {isCommitting
                ? "جاري الاستيراد..."
                : `تنفيذ الاستيراد (${validCount} صف صالح)`}
            </button>
          )}
        </div>
      </div>

      {commitSummary && (
        <div className="bg-green-50 border border-green-200 rounded-xl p-5 flex items-center gap-3 text-green-800">
          <CheckCircle2 className="w-6 h-6 shrink-0" />
          <div>
            <p className="font-semibold">تم تنفيذ الاستيراد الجماعي بنجاح</p>
            <p className="text-sm">
              منتجات جديدة: {commitSummary.createdCount} | منتجات محدثة:{" "}
              {commitSummary.updatedCount} | صفوف متجاهلة بأخطاء:{" "}
              {commitSummary.errorsCount}
            </p>
          </div>
        </div>
      )}

      {preview && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-card rounded-xl p-4 shadow-sm">
              <p className="text-xs text-muted-foreground">إجمالي الصفوف</p>
              <p className="text-2xl font-bold">{preview.summary.total}</p>
            </div>
            <div className="bg-card rounded-xl p-4 shadow-sm">
              <p className="text-xs text-muted-foreground">منتجات جديدة</p>
              <p className="text-2xl font-bold text-green-600">
                {preview.summary.validNew}
              </p>
            </div>
            <div className="bg-card rounded-xl p-4 shadow-sm">
              <p className="text-xs text-muted-foreground">تحديث موجود</p>
              <p className="text-2xl font-bold text-blue-600">
                {preview.summary.validUpdate}
              </p>
            </div>
            <div className="bg-card rounded-xl p-4 shadow-sm">
              <p className="text-xs text-muted-foreground">صفوف بها أخطاء</p>
              <p className="text-2xl font-bold text-red-600">
                {preview.summary.errors}
              </p>
            </div>
          </div>

          <div className="bg-card rounded-xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted">
                  <tr>
                    <th className="px-3 py-2 text-right font-semibold">الصف</th>
                    <th className="px-3 py-2 text-right font-semibold">SKU</th>
                    <th className="px-3 py-2 text-right font-semibold">المنتج</th>
                    <th className="px-3 py-2 text-right font-semibold">الفئة</th>
                    <th className="px-3 py-2 text-right font-semibold">الوحدة</th>
                    <th className="px-3 py-2 text-right font-semibold">السعر</th>
                    <th className="px-3 py-2 text-right font-semibold">الرصيد</th>
                    <th className="px-3 py-2 text-right font-semibold">الحالة / الملاحظات</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((row) => (
                    <tr key={row.rowNumber} className="border-t">
                      <td className="px-3 py-2 font-mono">{row.rowNumber}</td>
                      <td className="px-3 py-2 font-mono text-xs">{row.sku || "-"}</td>
                      <td className="px-3 py-2 font-medium">{row.nameAr || "-"}</td>
                      <td className="px-3 py-2">{row.categoryName || "-"}</td>
                      <td className="px-3 py-2">{row.unitName || "-"}</td>
                      <td className="px-3 py-2">
                        {formatCurrency(row.sellingPrice)}
                      </td>
                      <td className="px-3 py-2">{row.initialStock}</td>
                      <td className="px-3 py-2">
                        {row.status === "new" && (
                          <span className="px-2 py-0.5 rounded-full text-xs bg-green-100 text-green-700">
                            جديد صالح
                          </span>
                        )}
                        {row.status === "update" && (
                          <span className="px-2 py-0.5 rounded-full text-xs bg-blue-100 text-blue-700">
                            تحديث صالح
                          </span>
                        )}
                        {row.status === "error" && (
                          <div className="flex items-start gap-1 text-red-600 text-xs">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>{row.errors.join(" • ")}</span>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import Link from "next/link";
import {
  BarChart3,
  TrendingUp,
  Package,
  Users,
  Truck,
  ShoppingBag,
  CalendarClock,
  UserCheck,
  FileSpreadsheet,
  ArchiveX,
} from "lucide-react";

const reports = [
  {
    title: "تقرير المبيعات",
    description: "تحليل المبيعات اليومية وطرق الدفع والمنتجات الأكثر مبيعاً",
    href: "/dashboard/reports/sales",
    icon: BarChart3,
    color: "bg-blue-100 text-blue-600",
  },
  {
    title: "تقرير المشتريات",
    description: "تحليل المشتريات والموردين والدفعات والمستحقات",
    href: "/dashboard/reports/purchases",
    icon: ShoppingBag,
    color: "bg-indigo-100 text-indigo-600",
  },
  {
    title: "تقرير الأرباح",
    description: "تحليل الإيرادات والتكاليف وصافي الأرباح حسب التصنيف",
    href: "/dashboard/reports/profit",
    icon: TrendingUp,
    color: "bg-green-100 text-green-600",
  },
  {
    title: "تقرير المخزون",
    description: "حالة المخزون والمنتجات منخفضة والمنتجات النافدة",
    href: "/dashboard/reports/inventory",
    icon: Package,
    color: "bg-orange-100 text-orange-600",
  },
  {
    title: "تقرير قرب انتهاء الصلاحية",
    description: "متابعة التشغيلات المنتهية والقريبة من الانتهاء وشطبها فوراً",
    href: "/dashboard/reports/expiry",
    icon: CalendarClock,
    color: "bg-red-100 text-red-600",
  },
  {
    title: "تقرير أداء الكاشير وساعات الذروة",
    description: "مبيعات كل موظف، الورديات، الفروقات، وتوزيع المبيعات بالساعة",
    href: "/dashboard/reports/cashiers",
    icon: UserCheck,
    color: "bg-emerald-100 text-emerald-600",
  },
  {
    title: "كارت الصنف التفصيلي",
    description: "سجل الحركات التاريخي والرصيد التراكمي وتشغيلات الصنف",
    href: "/dashboard/reports/product-card",
    icon: FileSpreadsheet,
    color: "bg-amber-100 text-amber-700",
  },
  {
    title: "تقرير الأصناف الراكدة",
    description: "تحديد المنتجات بطيئة الحركة وحساب رأس المال المجمد بها",
    href: "/dashboard/reports/stagnant",
    icon: ArchiveX,
    color: "bg-rose-100 text-rose-600",
  },
  {
    title: "تقرير العملاء",
    description: "أفضل العملاء والأرصدة ونقاط الولاء وأحجام المشتريات",
    href: "/dashboard/reports/customers",
    icon: Users,
    color: "bg-purple-100 text-purple-600",
  },
  {
    title: "تقرير الموردين",
    description: "ملخص الموردين والمشتريات والمدفوعات المعلقة",
    href: "/dashboard/reports/suppliers",
    icon: Truck,
    color: "bg-cyan-100 text-cyan-600",
  },
];

export default function ReportsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">مركز التقارير</h1>
        <p className="text-muted-foreground">
          عرض جميع التقارير التشغيلية والمالية والتحليلية للسوبر ماركت
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {reports.map((report) => {
          const Icon = report.icon;
          return (
            <Link
              key={report.href}
              href={report.href}
              className="bg-card rounded-xl shadow-sm p-6 hover:shadow-md transition-shadow border border-transparent hover:border-primary/20"
            >
              <div className="flex items-start gap-4">
                <div className={`p-3 rounded-lg ${report.color}`}>
                  <Icon className="w-6 h-6" />
                </div>
                <div className="flex-1">
                  <h2 className="text-lg font-semibold text-foreground mb-1">
                    {report.title}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {report.description}
                  </p>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

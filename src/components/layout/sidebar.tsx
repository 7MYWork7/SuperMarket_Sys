"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  ShoppingBag,
  Users,
  Truck,
  Warehouse,
  CreditCard,
  TrendingUp,
  TrendingDown,
  FileText,
  Settings,
  BarChart3,
  Box,
  Receipt,
  UserCircle,
  BookOpen,
} from "lucide-react";

const menuItems = [
  {
    title: "الرئيسية",
    icon: LayoutDashboard,
    href: "/dashboard",
  },
  {
    title: "نقطة البيع",
    icon: Receipt,
    href: "/dashboard/pos",
  },
  {
    title: "المنتجات",
    icon: Package,
    href: "/dashboard/products",
    submenu: [
      { title: "قائمة المنتجات", href: "/dashboard/products" },
      { title: "الفئات", href: "/dashboard/categories" },
      { title: "العلامات التجارية", href: "/dashboard/brands" },
      { title: "الوحدات", href: "/dashboard/units" },
    ],
  },
  {
    title: "المخزون",
    icon: Warehouse,
    href: "/dashboard/inventory",
    submenu: [
      { title: "المخزون الحالي", href: "/dashboard/inventory" },
      { title: "حركات المخزون", href: "/dashboard/inventory/movements" },
      { title: "المستودعات", href: "/dashboard/warehouses" },
    ],
  },
  {
    title: "المبيعات",
    icon: ShoppingCart,
    href: "/dashboard/sales",
    submenu: [
      { title: "قائمة المبيعات", href: "/dashboard/sales" },
      { title: "مرتجعات المبيعات", href: "/dashboard/sales/returns" },
    ],
  },
  {
    title: "المشتريات",
    icon: ShoppingBag,
    href: "/dashboard/purchases",
    submenu: [
      { title: "قائمة المشتريات", href: "/dashboard/purchases" },
      { title: "مرتجعات المشتريات", href: "/dashboard/purchases/returns" },
    ],
  },
  {
    title: "العملاء",
    icon: Users,
    href: "/dashboard/customers",
  },
  {
    title: "الموردين",
    icon: Truck,
    href: "/dashboard/suppliers",
  },
  {
    title: "المالية",
    icon: CreditCard,
    href: "/dashboard/finance",
    submenu: [
      { title: "المصروفات", href: "/dashboard/expenses" },
      { title: "الإيرادات", href: "/dashboard/incomes" },
      { title: "الصناديق", href: "/dashboard/cash-registers" },
    ],
  },
  {
    title: "التقارير",
    icon: BarChart3,
    href: "/dashboard/reports",
    submenu: [
      { title: "تقرير المبيعات", href: "/dashboard/reports/sales" },
      { title: "تقرير المشتريات", href: "/dashboard/reports/purchases" },
      { title: "تقرير الأرباح", href: "/dashboard/reports/profit" },
      { title: "تقرير المخزون", href: "/dashboard/reports/inventory" },
      { title: "تقرير العملاء", href: "/dashboard/reports/customers" },
      { title: "تقرير الموردين", href: "/dashboard/reports/suppliers" },
    ],
  },
  {
    title: "الموظفين",
    icon: UserCircle,
    href: "/dashboard/users",
  },
  {
    title: "الإعدادات",
    icon: Settings,
    href: "/dashboard/settings",
  },
  {
    title: "دليل الاستخدام",
    icon: BookOpen,
    href: "/dashboard/usage-guide",
  },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="fixed top-0 right-0 h-screen w-64 bg-card border-l border-border overflow-y-auto z-40 hidden lg:block">
      {/* Logo */}
      <div className="p-6 border-b border-border">
        <h1 className="text-2xl font-bold text-primary">إدارة السوبر ماركت</h1>
      </div>

      {/* Navigation */}
      <nav className="p-4 space-y-1">
        {menuItems.map((item) => {
          const isActive = pathname === item.href;
          const Icon = item.icon;

          return (
            <div key={item.href}>
              <Link
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-4 py-3 rounded-md transition-colors",
                  isActive
                    ? "bg-primary text-primary-foreground"
                    : "text-foreground hover:bg-accent hover:text-accent-foreground"
                )}
              >
                <Icon className="w-5 h-5" />
                <span className="font-medium">{item.title}</span>
              </Link>

              {/* Submenu */}
              {item.submenu && pathname.startsWith(item.href) && (
                <div className="mr-8 mt-1 space-y-1">
                  {item.submenu.map((subitem) => {
                    const isSubActive = pathname === subitem.href;
                    return (
                      <Link
                        key={subitem.href}
                        href={subitem.href}
                        className={cn(
                          "block px-4 py-2 text-sm rounded-md transition-colors",
                          isSubActive
                            ? "bg-primary/10 text-primary font-medium"
                            : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                        )}
                      >
                        {subitem.title}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}

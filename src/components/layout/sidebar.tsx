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
  Settings,
  BarChart3,
  Receipt,
  UserCircle,
  BookOpen,
  X,
} from "lucide-react";

interface PermissionEntry {
  resource: string;
  action: string;
}

interface SubMenuItem {
  title: string;
  href: string;
  resource?: string;
  action?: string;
}

interface MenuItem {
  title: string;
  icon: typeof LayoutDashboard;
  href: string;
  resource?: string;
  action?: string;
  submenu?: SubMenuItem[];
}

const menuItems: MenuItem[] = [
  {
    title: "الرئيسية",
    icon: LayoutDashboard,
    href: "/dashboard",
  },
  {
    title: "نقطة البيع",
    icon: Receipt,
    href: "/dashboard/pos",
    resource: "sales",
    action: "create",
  },
  {
    title: "المنتجات",
    icon: Package,
    href: "/dashboard/products",
    submenu: [
      { title: "قائمة المنتجات", href: "/dashboard/products", resource: "products", action: "read" },
      { title: "الفئات", href: "/dashboard/categories", resource: "categories", action: "read" },
      { title: "العلامات التجارية", href: "/dashboard/brands", resource: "brands", action: "read" },
      { title: "الوحدات", href: "/dashboard/units", resource: "units", action: "read" },
      { title: "ملصقات الباركود", href: "/dashboard/products/labels", resource: "products", action: "read" },
      { title: "استيراد المنتجات", href: "/dashboard/products/import", resource: "products", action: "create" },
    ],
  },
  {
    title: "المخزون",
    icon: Warehouse,
    href: "/dashboard/inventory",
    submenu: [
      { title: "المخزون الحالي", href: "/dashboard/inventory", resource: "inventory", action: "read" },
      { title: "حركات المخزون", href: "/dashboard/inventory/movements", resource: "inventory", action: "read" },
      { title: "تسويات المخزون", href: "/dashboard/inventory/adjustments", resource: "inventory", action: "read" },
      { title: "تحويلات المخزون", href: "/dashboard/inventory/transfers", resource: "inventory", action: "read" },
      { title: "المنتجات التالفة", href: "/dashboard/inventory/damaged", resource: "inventory", action: "read" },
      { title: "جرد المخزون", href: "/dashboard/inventory/counting", resource: "inventory", action: "read" },
      { title: "المستودعات", href: "/dashboard/warehouses", resource: "warehouses", action: "read" },
    ],
  },
  {
    title: "المبيعات",
    icon: ShoppingCart,
    href: "/dashboard/sales",
    submenu: [
      { title: "قائمة المبيعات", href: "/dashboard/sales", resource: "sales", action: "read" },
      { title: "مرتجعات المبيعات", href: "/dashboard/sales/returns", resource: "sales", action: "read" },
      { title: "العروض الترويجية", href: "/dashboard/promotions", resource: "promotions", action: "read" },
    ],
  },
  {
    title: "المشتريات",
    icon: ShoppingBag,
    href: "/dashboard/purchases",
    submenu: [
      { title: "قائمة المشتريات", href: "/dashboard/purchases", resource: "purchases", action: "read" },
      { title: "مرتجعات المشتريات", href: "/dashboard/purchases/returns", resource: "purchases", action: "read" },
    ],
  },
  {
    title: "العملاء",
    icon: Users,
    href: "/dashboard/customers",
    resource: "customers",
    action: "read",
  },
  {
    title: "الموردين",
    icon: Truck,
    href: "/dashboard/suppliers",
    resource: "suppliers",
    action: "read",
  },
  {
    title: "المالية",
    icon: CreditCard,
    href: "/dashboard/finance",
    submenu: [
      { title: "ملخص المالية", href: "/dashboard/finance", resource: "expenses", action: "read" },
      { title: "المصروفات", href: "/dashboard/expenses", resource: "expenses", action: "read" },
      { title: "الإيرادات", href: "/dashboard/incomes", resource: "incomes", action: "read" },
      { title: "الصناديق", href: "/dashboard/cash-registers", resource: "cash_registers", action: "read" },
    ],
  },
  {
    title: "التقارير",
    icon: BarChart3,
    href: "/dashboard/reports",
    submenu: [
      { title: "مركز التقارير", href: "/dashboard/reports", resource: "reports", action: "read" },
      { title: "تقرير المبيعات", href: "/dashboard/reports/sales", resource: "reports", action: "read" },
      { title: "تقرير المشتريات", href: "/dashboard/reports/purchases", resource: "reports", action: "read" },
      { title: "تقرير الأرباح", href: "/dashboard/reports/profit", resource: "reports", action: "read" },
      { title: "تقرير المخزون", href: "/dashboard/reports/inventory", resource: "reports", action: "read" },
      { title: "تقرير الصلاحية", href: "/dashboard/reports/expiry", resource: "reports", action: "read" },
      { title: "أداء الكاشير والذروة", href: "/dashboard/reports/cashiers", resource: "reports", action: "read" },
      { title: "كارت الصنف", href: "/dashboard/reports/product-card", resource: "reports", action: "read" },
      { title: "الأصناف الراكدة", href: "/dashboard/reports/stagnant", resource: "reports", action: "read" },
      { title: "تقرير العملاء", href: "/dashboard/reports/customers", resource: "reports", action: "read" },
      { title: "تقرير الموردين", href: "/dashboard/reports/suppliers", resource: "reports", action: "read" },
    ],
  },
  {
    title: "الموظفين والإدارة",
    icon: UserCircle,
    href: "/dashboard/users",
    submenu: [
      { title: "الموظفين", href: "/dashboard/users", resource: "users", action: "read" },
      { title: "الأدوار والصلاحيات", href: "/dashboard/roles", resource: "roles", action: "read" },
      { title: "سجل التدقيق", href: "/dashboard/audit-logs", resource: "audit_logs", action: "read" },
    ],
  },
  {
    title: "الإعدادات",
    icon: Settings,
    href: "/dashboard/settings",
    resource: "settings",
    action: "read",
  },
  {
    title: "دليل الاستخدام",
    icon: BookOpen,
    href: "/dashboard/usage-guide",
  },
];

interface SidebarProps {
  open?: boolean;
  onClose?: () => void;
  userPermissions?: PermissionEntry[];
}

export default function Sidebar({
  open = false,
  onClose,
  userPermissions,
}: SidebarProps) {
  const pathname = usePathname();

  const hasPermission = (resource?: string, action = "read") => {
    if (!resource) return true;
    if (!userPermissions) return true;
    return userPermissions.some(
      (p) => p.resource === resource && p.action === action
    );
  };

  const visibleMenuItems = menuItems
    .map((item) => {
      if (!item.submenu) {
        return hasPermission(item.resource, item.action) ? item : null;
      }
      const visibleSubs = item.submenu.filter((sub) =>
        hasPermission(sub.resource, sub.action)
      );
      if (visibleSubs.length === 0) return null;
      return {
        ...item,
        href: visibleSubs.some((s) => s.href === item.href)
          ? item.href
          : visibleSubs[0].href,
        submenu: visibleSubs,
      };
    })
    .filter((item): item is MenuItem => item !== null);

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        className={cn(
          "fixed top-0 right-0 h-screen w-64 bg-card border-l border-border overflow-y-auto z-50 lg:z-40 transition-transform",
          open ? "block" : "hidden lg:block"
        )}
      >
        {/* Logo */}
        <div className="p-6 border-b border-border flex items-center justify-between">
          <h1 className="text-2xl font-bold text-primary">إدارة السوبر ماركت</h1>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="lg:hidden p-1.5 rounded-md hover:bg-accent"
              aria-label="إغلاق القائمة"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Navigation */}
        <nav className="p-4 space-y-1">
          {visibleMenuItems.map((item) => {
            const isSubmenuOpen = Boolean(
              item.submenu &&
                (pathname === item.href ||
                  pathname.startsWith(item.href + "/") ||
                  item.submenu.some(
                    (sub) =>
                      pathname === sub.href ||
                      pathname.startsWith(sub.href + "/")
                  ))
            );
            const isActive = pathname === item.href;
            const Icon = item.icon;

            return (
              <div key={item.title}>
                <Link
                  href={item.href}
                  onClick={onClose}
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
                {item.submenu && isSubmenuOpen && (
                  <div className="mr-8 mt-1 space-y-1">
                    {item.submenu.map((subitem) => {
                      const isSubActive = pathname === subitem.href;
                      return (
                        <Link
                          key={subitem.href}
                          href={subitem.href}
                          onClick={onClose}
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
    </>
  );
}

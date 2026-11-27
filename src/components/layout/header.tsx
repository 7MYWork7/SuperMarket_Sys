"use client";

import { useState, useEffect } from "react";
import { signOut } from "next-auth/react";
import { useTheme } from "next-themes";
import { usePathname } from "next/navigation";
import {
  Bell,
  Moon,
  Sun,
  Monitor,
  LogOut,
  User,
  ChevronDown,
} from "lucide-react";
import { toast } from "sonner";
import Link from "next/link";

interface HeaderProps {
  user: {
    fullName: string;
    username: string;
    role: string;
  };
  onMenuClick?: () => void;
}

export default function Header({ user, onMenuClick }: HeaderProps) {
  const { theme, setTheme } = useTheme();
  const pathname = usePathname();
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showThemeMenu, setShowThemeMenu] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    let cancelled = false;

    const loadUnread = () => {
      fetch("/api/notifications?filter=unread&limit=1")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!cancelled && data && typeof data.unreadCount === "number") {
            setUnreadCount(data.unreadCount);
          }
        })
        .catch(() => {});
    };

    loadUnread();
    const interval = setInterval(loadUnread, 60000);
    window.addEventListener("notifications-updated", loadUnread);

    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener("notifications-updated", loadUnread);
    };
  }, [pathname]);

  const handleSignOut = async () => {
    try {
      await signOut({ callbackUrl: "/login" });
      toast.success("تم تسجيل الخروج بنجاح");
    } catch (error) {
      toast.error("حدث خطأ أثناء تسجيل الخروج");
    }
  };

  const getThemeIcon = () => {
    if (!mounted) return <Monitor className="w-5 h-5" />;
    switch (theme) {
      case "dark":
        return <Moon className="w-5 h-5" />;
      case "light":
        return <Sun className="w-5 h-5" />;
      default:
        return <Monitor className="w-5 h-5" />;
    }
  };

  const getThemeLabel = () => {
    switch (theme) {
      case "dark":
        return "الوضع الداكن";
      case "light":
        return "الوضع المضيء";
      default:
        return "وضع النظام";
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-card border-b border-border px-6 py-4">
      <div className="flex items-center justify-between">
        {/* Mobile Menu Button */}
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="فتح القائمة"
          className="lg:hidden p-2 hover:bg-accent rounded-md"
        >
          <svg
            className="w-6 h-6"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 6h16M4 12h16M4 18h16"
            />
          </svg>
        </button>

        {/* Title */}
        <div className="hidden lg:block">
          <h2 className="text-xl font-semibold text-foreground">لوحة التحكم</h2>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-3">
          {/* Notifications */}
          <Link
            href="/dashboard/notifications"
            className="relative p-2 hover:bg-accent rounded-md transition-colors"
            aria-label="الإشعارات"
          >
            <Bell className="w-5 h-5 text-foreground" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-red-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </Link>

          {/* Theme Switcher */}
          <div className="relative">
            <button
              onClick={() => setShowThemeMenu(!showThemeMenu)}
              className="flex items-center gap-2 p-2 hover:bg-accent rounded-md transition-colors"
            >
              {getThemeIcon()}
            </button>

            {showThemeMenu && (
              <div className="absolute left-0 mt-2 w-48 bg-popover border border-border rounded-md shadow-lg py-1 z-50">
                <button
                  onClick={() => {
                    setTheme("light");
                    setShowThemeMenu(false);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2 hover:bg-accent text-right"
                >
                  <Sun className="w-4 h-4" />
                  <span>الوضع المضيء</span>
                </button>
                <button
                  onClick={() => {
                    setTheme("dark");
                    setShowThemeMenu(false);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2 hover:bg-accent text-right"
                >
                  <Moon className="w-4 h-4" />
                  <span>الوضع الداكن</span>
                </button>
                <button
                  onClick={() => {
                    setTheme("system");
                    setShowThemeMenu(false);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2 hover:bg-accent text-right"
                >
                  <Monitor className="w-4 h-4" />
                  <span>وضع النظام</span>
                </button>
              </div>
            )}
          </div>

          {/* User Menu */}
          <div className="relative">
            <button
              onClick={() => setShowUserMenu(!showUserMenu)}
              className="flex items-center gap-2 p-2 hover:bg-accent rounded-md transition-colors"
            >
              <div className="w-8 h-8 bg-primary rounded-full flex items-center justify-center">
                <User className="w-5 h-5 text-primary-foreground" />
              </div>
              <div className="hidden md:block text-right">
                <p className="text-sm font-medium text-foreground">
                  {user.fullName}
                </p>
                <p className="text-xs text-muted-foreground">{user.role}</p>
              </div>
              <ChevronDown className="w-4 h-4 text-muted-foreground" />
            </button>

            {showUserMenu && (
              <div className="absolute left-0 mt-2 w-56 bg-popover border border-border rounded-md shadow-lg py-1 z-50">
                <div className="px-4 py-3 border-b border-border">
                  <p className="text-sm font-medium text-foreground">
                    {user.fullName}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    @{user.username}
                  </p>
                </div>
                <button
                  onClick={handleSignOut}
                  className="w-full flex items-center gap-3 px-4 py-2 hover:bg-accent text-right text-destructive"
                >
                  <LogOut className="w-4 h-4" />
                  <span>تسجيل الخروج</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

"use client";

import { ReactNode, useState } from "react";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { SettingsProvider } from "@/components/providers/settings-provider";

interface DashboardShellProps {
  user: {
    fullName: string;
    username: string;
    role: string;
    permissions?: Array<{
      resource: string;
      action: string;
    }>;
  };
  initialSettings?: Record<string, string>;
  children: ReactNode;
}

export default function DashboardShell({
  user,
  initialSettings = {},
  children,
}: DashboardShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <SettingsProvider initialSettings={initialSettings}>
      <div className="min-h-screen bg-background">
        <Sidebar
          open={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
          userPermissions={user.permissions}
        />
        <div className="lg:mr-64">
          <Header
            user={user}
            onMenuClick={() => setMobileMenuOpen((prev) => !prev)}
          />
          <main className="p-4 sm:p-6">{children}</main>
        </div>
      </div>
    </SettingsProvider>
  );
}

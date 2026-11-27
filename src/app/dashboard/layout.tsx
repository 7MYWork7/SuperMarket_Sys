import { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getSystemSettings } from "@/lib/settings";
import { configureCurrency } from "@/lib/utils";
import DashboardShell from "@/components/layout/dashboard-shell";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await getServerSession(authOptions);

  if (!session || session.user.isActive === false) {
    redirect("/login");
  }

  const settings = await getSystemSettings();
  configureCurrency(settings.currency, settings.currencySymbol);

  return (
    <DashboardShell user={session.user} initialSettings={settings}>
      {children}
    </DashboardShell>
  );
}

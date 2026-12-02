import React, { useState } from "react";
import { Header } from "./Header";
import { NAV_ITEMS } from "./navigation";
import { Sidebar } from "./Sidebar";
import type { NavSectionId } from "../../types/system";

interface MainLayoutProps {
  activeSection: NavSectionId;
  onSelectSection: (id: NavSectionId) => void;
  apiStatus: "healthy" | "degraded" | "offline" | "checking";
  isRefreshing: boolean;
  onRefresh: () => void;
  children: React.ReactNode;
}

export function MainLayout({
  activeSection,
  onSelectSection,
  apiStatus,
  isRefreshing,
  onRefresh,
  children,
}: MainLayoutProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const currentNav =
    NAV_ITEMS.find((item) => item.id === activeSection) ?? NAV_ITEMS[0];

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-navy-950 dark:text-slate-100">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={onSelectSection}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          currentNav={currentNav}
          apiStatus={apiStatus}
          isRefreshing={isRefreshing}
          onRefresh={onRefresh}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onOpenSettings={() => onSelectSection("settings")}
        />
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
}

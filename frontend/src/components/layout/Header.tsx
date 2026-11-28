import { LogOut, Menu, Moon, RefreshCw, Sun, User } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { StatusBadge } from "../common/StatusBadge";
import type { NavItem } from "./navigation";

interface HeaderProps {
  currentNav: NavItem;
  apiStatus: "healthy" | "degraded" | "offline" | "checking";
  isRefreshing: boolean;
  onRefresh: () => void;
  onOpenMobileMenu: () => void;
}

export function Header({
  currentNav,
  apiStatus,
  isRefreshing,
  onRefresh,
  onOpenMobileMenu,
}: HeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const { user, logout } = useAuth();

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/85 px-4 backdrop-blur-md dark:border-navy-800 dark:bg-navy-950/85 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation"
          className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-navy-700 dark:text-slate-300 dark:hover:bg-navy-800 lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h1 className="truncate text-base font-semibold text-slate-900 dark:text-white sm:text-lg">
              {currentNav.label}
            </h1>
            <span className="hidden rounded-md border border-blue-500/25 bg-blue-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-blue-600 dark:text-blue-400 sm:inline-block">
              v1.0
            </span>
          </div>
          <p className="hidden truncate text-xs text-slate-500 dark:text-slate-400 sm:block">
            {currentNav.subtitle}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <StatusBadge
          status={apiStatus === "checking" ? "initialized" : apiStatus}
          label={
            apiStatus === "checking"
              ? "Checking API"
              : apiStatus === "healthy"
              ? "API Connected"
              : apiStatus === "degraded"
              ? "API Degraded"
              : "API Offline"
          }
        />

        {user && (
          <div className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-300 md:inline-flex">
            <User className="h-3.5 w-3.5 text-blue-500" />
            <span>{user.full_name || user.username}</span>
          </div>
        )}

        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          aria-label="Refresh backend telemetry"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-60 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-300 dark:hover:bg-navy-800"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
          />
          <span className="hidden sm:inline">Refresh</span>
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle color theme"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-300 dark:hover:bg-navy-800"
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4 text-slate-600" />
          )}
        </button>

        <button
          type="button"
          onClick={() => void logout()}
          aria-label="Sign out"
          title="Sign out"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-rose-500/40 hover:text-rose-600 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-300 dark:hover:text-rose-400"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Sign Out</span>
        </button>
      </div>
    </header>
  );
}

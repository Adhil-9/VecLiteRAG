import { useEffect, useRef, useState } from "react";
import {
  Calendar,
  ChevronDown,
  LogOut,
  Mail,
  Menu,
  Moon,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sun,
  User,
} from "lucide-react";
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
  onOpenSettings?: () => void;
}

export function Header({
  currentNav,
  apiStatus,
  isRefreshing,
  onRefresh,
  onOpenMobileMenu,
  onOpenSettings,
}: HeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!profileOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        profileRef.current &&
        !profileRef.current.contains(event.target as Node)
      ) {
        setProfileOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setProfileOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [profileOpen]);

  const displayName = user?.full_name?.trim() || user?.username || "User";
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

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
          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => setProfileOpen((prev) => !prev)}
              aria-expanded={profileOpen}
              aria-label="Open user profile details"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-blue-500/40 hover:bg-slate-100 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-200 dark:hover:bg-navy-800"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-violet-600 font-mono text-[10px] font-semibold text-white">
                {initials || <User className="h-3 w-3" />}
              </span>
              <span className="hidden max-w-[120px] truncate sm:inline">
                {displayName}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                  profileOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl shadow-slate-950/15 dark:border-navy-700 dark:bg-navy-900">
                <div className="flex items-center gap-3 border-b border-slate-200 pb-3 dark:border-navy-800">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-violet-600 font-mono text-sm font-semibold text-white">
                    {initials || <User className="h-5 w-5" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {displayName}
                    </p>
                    <p className="truncate font-mono text-xs text-slate-500 dark:text-slate-400">
                      @{user.username}
                    </p>
                  </div>
                  <StatusBadge status="healthy" label={user.role} />
                </div>

                <div className="mt-3 space-y-2 text-xs">
                  <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-slate-700 dark:bg-navy-950/70 dark:text-slate-300">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-blue-500" />
                    <span className="truncate">{user.email}</span>
                  </div>
                  <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-slate-700 dark:bg-navy-950/70 dark:text-slate-300">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    <span>User ID: #{user.id} (JWT Active)</span>
                  </div>
                  <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-slate-700 dark:bg-navy-950/70 dark:text-slate-300">
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-violet-500" />
                    <span>
                      Joined {new Date(user.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-2 border-t border-slate-200 pt-3 dark:border-navy-800">
                  {onOpenSettings && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onOpenSettings();
                      }}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-200 dark:hover:bg-navy-700"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      Edit Profile
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      void logout();
                    }}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-400"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </button>
                </div>
              </div>
            )}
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

import type { LucideIcon } from "lucide-react";

interface MetricCardProps {
  title: string;
  value: string;
  subtitle: string;
  icon: LucideIcon;
  accent?: "blue" | "violet" | "emerald" | "slate";
  loading?: boolean;
}

const ACCENT_CLASSES: Record<NonNullable<MetricCardProps["accent"]>, string> = {
  blue: "bg-blue-500/10 text-blue-500 dark:text-blue-400 border-blue-500/20",
  violet:
    "bg-violet-500/10 text-violet-500 dark:text-violet-400 border-violet-500/20",
  emerald:
    "bg-emerald-500/10 text-emerald-500 dark:text-emerald-400 border-emerald-500/20",
  slate: "bg-slate-500/10 text-slate-500 dark:text-slate-400 border-slate-500/20",
};

export function MetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accent = "blue",
  loading = false,
}: MetricCardProps) {
  return (
    <div className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-200 hover:border-blue-500/40 dark:border-navy-700/80 dark:bg-navy-900/90 dark:hover:border-blue-500/40">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {title}
          </p>
          {loading ? (
            <div className="h-8 w-24 animate-pulse rounded-md bg-slate-200 dark:bg-navy-800" />
          ) : (
            <p className="font-mono text-2xl font-semibold tabular-nums tracking-tight text-slate-900 dark:text-white">
              {value}
            </p>
          )}
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${ACCENT_CLASSES[accent]}`}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
        {subtitle}
      </p>
    </div>
  );
}

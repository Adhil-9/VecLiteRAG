interface StatusBadgeProps {
  status: string;
  label?: string;
}

const STATUS_STYLES: Record<string, string> = {
  healthy:
    "bg-emerald-500/10 text-emerald-500 border-emerald-500/25 dark:text-emerald-400",
  indexed:
    "bg-emerald-500/10 text-emerald-500 border-emerald-500/25 dark:text-emerald-400",
  active_telemetry:
    "bg-blue-500/10 text-blue-600 border-blue-500/25 dark:text-blue-400",
  processing:
    "bg-blue-500/10 text-blue-600 border-blue-500/25 dark:text-blue-400",
  initialized:
    "bg-violet-500/10 text-violet-600 border-violet-500/25 dark:text-violet-400",
  uploaded:
    "bg-violet-500/10 text-violet-600 border-violet-500/25 dark:text-violet-400",
  degraded:
    "bg-amber-500/10 text-amber-600 border-amber-500/25 dark:text-amber-400",
  offline:
    "bg-rose-500/10 text-rose-600 border-rose-500/25 dark:text-rose-400",
  failed:
    "bg-rose-500/10 text-rose-600 border-rose-500/25 dark:text-rose-400",
};

export function StatusBadge({ status, label }: StatusBadgeProps) {
  const style =
    STATUS_STYLES[status] ??
    "bg-slate-500/10 text-slate-600 border-slate-500/25 dark:text-slate-300";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${style}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label ?? status.replace(/_/g, " ")}
    </span>
  );
}

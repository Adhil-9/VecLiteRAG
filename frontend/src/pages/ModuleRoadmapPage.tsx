import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Layers } from "lucide-react";
import { extractApiError } from "../api/client";
import { fetchModuleStatus } from "../api/systemApi";
import { EmptyState, ErrorBanner, LoadingState } from "../components/common/PanelState";
import { StatusBadge } from "../components/common/StatusBadge";
import type { NavItem } from "../components/layout/navigation";
import type { ModuleStatusResponse } from "../types/system";

interface ModuleRoadmapPageProps {
  navItem: NavItem;
  backendPrefix: string;
}

export function ModuleRoadmapPage({
  navItem,
  backendPrefix,
}: ModuleRoadmapPageProps) {
  const [data, setData] = useState<ModuleStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadModule = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetchModuleStatus(backendPrefix);
      setData(response);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [backendPrefix]);

  useEffect(() => {
    void loadModule();
  }, [loadModule]);

  if (loading && !data) {
    return <LoadingState message={`Checking ${navItem.label} backend module...`} />;
  }

  return (
    <div className="space-y-6">
      {error && <ErrorBanner message={error} onRetry={() => void loadModule()} />}

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-500/25 bg-blue-500/10 text-blue-500 dark:text-blue-400">
              <navItem.icon className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  {navItem.label}
                </h2>
                {data && <StatusBadge status={data.status} />}
                {data && (
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs text-slate-600 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-300">
                    Target: Phase {data.target_phase}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                {data?.summary ?? navItem.subtitle}
              </p>
            </div>
          </div>
        </div>

        {data?.capabilities && data.capabilities.length > 0 && (
          <div className="mt-6">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Module Capabilities
            </h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {data.capabilities.map((cap) => (
                <div
                  key={cap}
                  className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-700 dark:border-navy-800 dark:bg-navy-950/60 dark:text-slate-200"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-500" />
                  <span>{cap}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {data?.thresholds && (
          <div className="mt-6">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Configured Adaptive Top-K Thresholds (Backend Settings)
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {Object.entries(data.thresholds).map(([key, value]) => (
                <div
                  key={key}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-navy-800 dark:bg-navy-950/60"
                >
                  <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {key}
                  </p>
                  <p className="mt-1 font-mono text-base font-semibold text-slate-900 dark:text-white">
                    {value}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <EmptyState
        title={`${navItem.label} Workspace Ready`}
        description={`API connectivity to /api/v1/${backendPrefix}/status/ is verified. Full interactive workflows for ${navItem.label} will be enabled in the scheduled implementation phase.`}
        icon={Layers}
        badge={data ? `Phase ${data.target_phase}` : "Phase 1 Foundation"}
      />
    </div>
  );
}

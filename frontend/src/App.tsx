import { useCallback, useEffect, useState } from "react";
import { extractApiError } from "./api/client";
import { fetchHealth, fetchOverviewMetrics } from "./api/systemApi";
import { LoadingState } from "./components/common/PanelState";
import { MainLayout } from "./components/layout/MainLayout";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import { AdaptiveOptimizerPage } from "./pages/AdaptiveOptimizerPage";
import { AIChatPage } from "./pages/AIChatPage";
import { AuthPage } from "./pages/AuthPage";
import { DocumentsPage } from "./pages/DocumentsPage";
import { OverviewPage } from "./pages/OverviewPage";
import { PerformanceAnalyticsPage } from "./pages/PerformanceAnalyticsPage";
import { QueryHistoryPage } from "./pages/QueryHistoryPage";
import { SettingsPage } from "./pages/SettingsPage";
import { VectorDatabasePage } from "./pages/VectorDatabasePage";
import type { HealthResponse, NavSectionId, OverviewMetrics } from "./types/system";

function DashboardShell() {
  const [activeSection, setActiveSection] = useState<NavSectionId>("overview");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [overview, setOverview] = useState<OverviewMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSystemTelemetry = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [healthData, overviewData] = await Promise.all([
        fetchHealth(),
        fetchOverviewMetrics(),
      ]);
      setHealth(healthData);
      setOverview(overviewData);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSystemTelemetry();
  }, [loadSystemTelemetry]);

  const apiStatus =
    loading && !health
      ? "checking"
      : error
      ? "offline"
      : health?.status ?? "offline";

  const renderSection = () => {
    switch (activeSection) {
      case "overview":
        return (
          <OverviewPage
            health={health}
            overview={overview}
            loading={loading}
            error={error}
            onRetry={() => void loadSystemTelemetry()}
            onNavigate={setActiveSection}
          />
        );
      case "chat":
        return (
          <AIChatPage onQueryCompleted={() => void loadSystemTelemetry()} />
        );
      case "documents":
        return (
          <DocumentsPage
            onDocumentsChanged={() => void loadSystemTelemetry()}
          />
        );
      case "vector-db":
        return <VectorDatabasePage />;
      case "analytics":
        return <PerformanceAnalyticsPage />;
      case "optimizer":
        return <AdaptiveOptimizerPage />;
      case "history":
        return <QueryHistoryPage />;
      case "settings":
        return <SettingsPage health={health} />;
      default:
        return (
          <OverviewPage
            health={health}
            overview={overview}
            loading={loading}
            error={error}
            onRetry={() => void loadSystemTelemetry()}
          />
        );
    }
  };

  return (
    <MainLayout
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      apiStatus={apiStatus}
      isRefreshing={loading}
      onRefresh={() => void loadSystemTelemetry()}
    >
      {renderSection()}
    </MainLayout>
  );
}

function AuthenticatedApp() {
  const { isAuthenticated, isInitializing } = useAuth();

  if (isInitializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 dark:bg-navy-950">
        <div className="w-full max-w-md">
          <LoadingState message="Verifying JWT session..." />
        </div>
      </div>
    );
  }

  return isAuthenticated ? <DashboardShell /> : <AuthPage />;
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AuthenticatedApp />
      </AuthProvider>
    </ThemeProvider>
  );
}

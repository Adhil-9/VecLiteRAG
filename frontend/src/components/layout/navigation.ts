import {
  Activity,
  BarChart3,
  Cpu,
  Database,
  FileText,
  History,
  LayoutDashboard,
  MessageSquare,
  Settings,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { NavSectionId } from "../../types/system";

export interface NavItem {
  id: NavSectionId;
  label: string;
  subtitle: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  {
    id: "overview",
    label: "Overview",
    subtitle: "System telemetry, KPIs, and architecture readiness",
    icon: LayoutDashboard,
  },
  {
    id: "chat",
    label: "AI Chat",
    subtitle: "Grounded PDF question answering with citations",
    icon: MessageSquare,
  },
  {
    id: "documents",
    label: "Documents",
    subtitle: "PDF ingestion, PyMuPDF extraction, and chunk lifecycle",
    icon: FileText,
  },
  {
    id: "vector-db",
    label: "Vector Database",
    subtitle: "PGVector storage, embeddings, and similarity index",
    icon: Database,
  },
  {
    id: "analytics",
    label: "Performance Analytics",
    subtitle: "P50/P95 latency, throughput, and RAG benchmarking",
    icon: BarChart3,
  },
  {
    id: "optimizer",
    label: "Adaptive Optimizer",
    subtitle: "Rule-based Top-K control, Redis cache, and psutil telemetry",
    icon: Cpu,
  },
  {
    id: "history",
    label: "Query History",
    subtitle: "Per-query latency breakdown and cache hit logs",
    icon: History,
  },
  {
    id: "settings",
    label: "Settings",
    subtitle: "Model, embedding, and threshold configuration",
    icon: Settings,
  },
];

export const BRAND_ICON = Activity;

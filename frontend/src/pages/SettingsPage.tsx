import React, { useEffect, useState } from "react";
import { CheckCircle2, Cpu, Database, Save, Shield, UserCheck } from "lucide-react";
import { extractApiError } from "../api/client";
import { fetchRAGConfig, updateRAGConfig } from "../api/documentsApi";
import { fetchModuleStatus } from "../api/systemApi";
import { ErrorBanner } from "../components/common/PanelState";
import { StatusBadge } from "../components/common/StatusBadge";
import { useAuth } from "../context/AuthContext";
import type { HealthResponse, ModuleStatusResponse } from "../types/system";

interface SettingsPageProps {
  health: HealthResponse | null;
}

export function SettingsPage({ health }: SettingsPageProps) {
  const { user, updateProfile } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [embeddingModel, setEmbeddingModel] = useState("nomic-embed-text");
  const [llmModel, setLlmModel] = useState("qwen2.5:1.5b");
  const [chunkSize, setChunkSize] = useState(800);
  const [chunkOverlap, setChunkOverlap] = useState(150);
  const [defaultTopK, setDefaultTopK] = useState(5);
  const [temperature, setTemperature] = useState(0.2);
  const [savingRag, setSavingRag] = useState(false);
  const [ragSaveMessage, setRagSaveMessage] = useState<string | null>(null);

  const [optimizerStatus, setOptimizerStatus] =
    useState<ModuleStatusResponse | null>(null);

  useEffect(() => {
    setFullName(user?.full_name ?? "");
    setEmail(user?.email ?? "");
  }, [user]);

  useEffect(() => {
    void fetchModuleStatus("optimizer")
      .then(setOptimizerStatus)
      .catch(() => setOptimizerStatus(null));
    void fetchRAGConfig()
      .then((cfg) => {
        setEmbeddingModel(cfg.embedding_model);
        setLlmModel(cfg.llm_model);
        setChunkSize(cfg.chunk_size);
        setChunkOverlap(cfg.chunk_overlap);
        setDefaultTopK(cfg.default_top_k);
        setTemperature(cfg.temperature);
      })
      .catch(() => {});
  }, []);

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setSaveMessage(null);
    try {
      await updateProfile({ full_name: fullName, email });
      setSaveMessage("Profile updated successfully.");
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRagConfig = async (event: React.FormEvent) => {
    event.preventDefault();
    setSavingRag(true);
    setError(null);
    setRagSaveMessage(null);
    try {
      const updated = await updateRAGConfig({
        embedding_model: embeddingModel,
        llm_model: llmModel,
        chunk_size: chunkSize,
        chunk_overlap: chunkOverlap,
        default_top_k: defaultTopK,
        temperature,
      });
      setEmbeddingModel(updated.embedding_model);
      setLlmModel(updated.llm_model);
      setRagSaveMessage("RAG model and retrieval defaults saved.");
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSavingRag(false);
    }
  };

  return (
    <div className="space-y-6">
      {error && <ErrorBanner message={error} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Account Profile Card */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90 lg:col-span-7">
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-blue-500/25 bg-blue-500/10 text-blue-500">
                <UserCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Account Profile
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Manage your JWT-authenticated researcher profile
                </p>
              </div>
            </div>
            <StatusBadge status="healthy" label={user?.role ?? "researcher"} />
          </div>

          <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Username
                </label>
                <input
                  type="text"
                  disabled
                  value={user?.username ?? ""}
                  className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 font-mono text-sm text-slate-500 dark:border-navy-800 dark:bg-navy-950/80 dark:text-slate-400"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Full Name
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-white"
              />
            </div>

            {saveMessage && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-600 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                <span>{saveMessage}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-500 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Saving..." : "Save Profile Changes"}
            </button>
          </form>
        </section>

        {/* Persistence & Security Status Card */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90 lg:col-span-5">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-violet-500/25 bg-violet-500/10 text-violet-500">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Database & Security
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Live backend storage & JWT configuration
              </p>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-navy-800 dark:bg-navy-950/60">
              <span className="text-slate-500 dark:text-slate-400">Active DB Engine</span>
              <span className="font-mono font-semibold capitalize text-slate-900 dark:text-white">
                {health?.runtime.database_engine ?? "unknown"}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-navy-800 dark:bg-navy-950/60">
              <span className="text-slate-500 dark:text-slate-400">PGVector Extension</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                {health?.runtime.pgvector_enabled ? "Enabled" : "PostgreSQL Required"}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-navy-800 dark:bg-navy-950/60">
              <span className="text-slate-500 dark:text-slate-400">API Auth Policy</span>
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                <Shield className="h-3.5 w-3.5" />
                JWT Bearer
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Configurable RAG Engine Models & Parameters */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-blue-500/25 bg-blue-500/10 text-blue-500">
            <Cpu className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              RAG Engine & Model Configuration
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Configure Ollama embedding model, LLM model, chunking, and retrieval defaults
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleSaveRagConfig(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Embedding Model
              </label>
              <input
                type="text"
                required
                value={embeddingModel}
                onChange={(e) => setEmbeddingModel(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Ollama LLM Model
              </label>
              <input
                type="text"
                required
                value={llmModel}
                onChange={(e) => setLlmModel(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Default Top-K
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={defaultTopK}
                onChange={(e) => setDefaultTopK(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Chunk Size (chars)
              </label>
              <input
                type="number"
                min={200}
                max={4000}
                value={chunkSize}
                onChange={(e) => setChunkSize(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Chunk Overlap (chars)
              </label>
              <input
                type="number"
                min={0}
                max={1000}
                value={chunkOverlap}
                onChange={(e) => setChunkOverlap(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                LLM Temperature
              </label>
              <input
                type="number"
                step="0.1"
                min={0}
                max={1.5}
                value={temperature}
                onChange={(e) => setTemperature(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-white"
              />
            </div>
          </div>

          {ragSaveMessage && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-600 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              <span>{ragSaveMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={savingRag}
            className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white transition hover:from-blue-500 hover:to-violet-500 disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            {savingRag ? "Saving RAG Config..." : "Save RAG Configuration"}
          </button>
        </form>
      </section>

      {/* Optimizer Defaults */}
      {optimizerStatus?.thresholds && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90">
          <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
            Adaptive Optimizer Threshold Defaults
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(optimizerStatus.thresholds).map(([key, value]) => (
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
        </section>
      )}
    </div>
  );
}

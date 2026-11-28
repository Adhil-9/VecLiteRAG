import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Eye,
  FileText,
  Loader2,
  RefreshCw,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { extractApiError } from "../api/client";
import {
  deleteDocument,
  fetchDocumentChunks,
  fetchDocuments,
  reprocessDocument,
  uploadDocument,
} from "../api/documentsApi";
import { EmptyState, ErrorBanner, LoadingState } from "../components/common/PanelState";
import { StatusBadge } from "../components/common/StatusBadge";
import type { DocumentChunkRecord, DocumentRecord } from "../types/documents";

interface DocumentsPageProps {
  onDocumentsChanged?: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DocumentsPage({ onDocumentsChanged }: DocumentsPageProps) {
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [customTitle, setCustomTitle] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [inspectedDoc, setInspectedDoc] = useState<DocumentRecord | null>(null);
  const [chunks, setChunks] = useState<DocumentChunkRecord[]>([]);
  const [chunksLoading, setChunksLoading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchDocuments();
      setDocuments(list);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  const handleFileSelection = (file: File | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setError("Please select a valid .pdf document.");
      return;
    }
    setError(null);
    setSelectedFile(file);
    if (!customTitle.trim()) {
      setCustomTitle(file.name.replace(/\.pdf$/i, ""));
    }
  };

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setDragActive(false);
    const file = event.dataTransfer.files?.[0];
    handleFileSelection(file);
  };

  const handleUpload = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedFile) return;

    setUploading(true);
    setUploadProgress(0);
    setError(null);
    try {
      const created = await uploadDocument(
        selectedFile,
        customTitle,
        setUploadProgress
      );
      setDocuments((prev) => [created, ...prev]);
      setSelectedFile(null);
      setCustomTitle("");
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      onDocumentsChanged?.();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleReprocess = async (docId: string) => {
    setBusyDocId(docId);
    setError(null);
    try {
      const updated = await reprocessDocument(docId);
      setDocuments((prev) => prev.map((d) => (d.id === docId ? updated : d)));
      onDocumentsChanged?.();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setBusyDocId(null);
    }
  };

  const handleDelete = async (docId: string) => {
    setBusyDocId(docId);
    setError(null);
    try {
      await deleteDocument(docId);
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      if (inspectedDoc?.id === docId) {
        setInspectedDoc(null);
        setChunks([]);
      }
      onDocumentsChanged?.();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setBusyDocId(null);
    }
  };

  const handleInspectChunks = async (doc: DocumentRecord) => {
    setInspectedDoc(doc);
    setChunksLoading(true);
    setError(null);
    try {
      const data = await fetchDocumentChunks(doc.id);
      setChunks(data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setChunksLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {error && <ErrorBanner message={error} onRetry={() => void loadDocuments()} />}

      {/* Drag & Drop PDF Upload Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90">
        <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Upload PDF Document
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Extracts text via PyMuPDF, splits chunks via LangChain, and embeds with Nomic Embed Text.
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleUpload(e)} className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition ${
              dragActive
                ? "border-blue-500 bg-blue-500/10"
                : "border-slate-300 bg-slate-50/70 hover:border-blue-500/60 dark:border-navy-700 dark:bg-navy-950/60"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              onChange={(e) => handleFileSelection(e.target.files?.[0])}
              className="hidden"
            />
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-blue-500/25 bg-blue-500/10 text-blue-500">
              <UploadCloud className="h-5 w-5" />
            </div>
            {selectedFile ? (
              <div className="mt-3 space-y-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {selectedFile.name}
                </p>
                <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  {formatBytes(selectedFile.size)} • Ready to upload & index
                </p>
              </div>
            ) : (
              <div className="mt-3 space-y-1">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  Drag and drop a PDF here, or click to browse
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Validates PDF signature and page content automatically
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Optional document title..."
              disabled={uploading}
              className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-white"
            />
            <button
              type="submit"
              disabled={!selectedFile || uploading}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:from-blue-500 hover:to-violet-500 disabled:opacity-50"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>
                    {uploadProgress < 100
                      ? `Uploading ${uploadProgress}%`
                      : "Indexing Chunks..."}
                  </span>
                </>
              ) : (
                <>
                  <UploadCloud className="h-4 w-4" />
                  <span>Upload & Index PDF</span>
                </>
              )}
            </button>
          </div>

          {uploading && (
            <div className="space-y-1.5">
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-navy-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all duration-200"
                  style={{ width: `${Math.max(8, uploadProgress)}%` }}
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {uploadProgress < 100
                  ? `Transferring PDF (${uploadProgress}%)...`
                  : "Running PyMuPDF extraction, LangChain chunking, and Nomic Embed Text embeddings..."}
              </p>
            </div>
          )}
        </form>
      </section>

      {/* Document Listing */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Your Indexed Corpus
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              User-scoped documents and vector indexing status
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadDocuments()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 dark:border-navy-700 dark:text-slate-300 dark:hover:bg-navy-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Reload
          </button>
        </div>

        {loading && documents.length === 0 ? (
          <LoadingState message="Loading your PDF documents..." />
        ) : documents.length === 0 ? (
          <EmptyState
            title="No documents uploaded yet"
            description="Upload a PDF above to extract pages, split text chunks, and store Nomic embeddings in PGVector."
            icon={FileText}
          />
        ) : (
          <div className="space-y-3">
            {documents.map((doc) => {
              const isBusy = busyDocId === doc.id;
              return (
                <div
                  key={doc.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition hover:border-blue-500/40 dark:border-navy-800 dark:bg-navy-950/60"
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <FileText className="h-4 w-4 shrink-0 text-blue-500" />
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                          {doc.title}
                        </p>
                        <StatusBadge status={doc.status} />
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                        <span>{formatBytes(doc.file_size_bytes)}</span>
                        <span>{doc.page_count} pages</span>
                        <span>{doc.chunk_count} chunks</span>
                        {doc.processing_time_ms !== null && (
                          <span>{doc.processing_time_ms.toFixed(0)} ms</span>
                        )}
                        {doc.embedding_model && <span>{doc.embedding_model}</span>}
                      </div>
                      {doc.status === "failed" && doc.error_message && (
                        <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                          Error: {doc.error_message}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {doc.chunk_count > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleInspectChunks(doc)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-200 dark:hover:bg-navy-800"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Chunks
                        </button>
                      )}
                      {doc.status === "failed" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleReprocess(doc.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-1.5 text-xs font-medium text-blue-600 transition hover:bg-blue-500/20 disabled:opacity-50 dark:text-blue-400"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? "animate-spin" : ""}`} />
                          Retry Index
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDelete(doc.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Extracted Chunks Inspector */}
      {inspectedDoc && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Extracted Chunks — {inspectedDoc.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Page-preserved LangChain chunks stored in DocumentChunk
              </p>
            </div>
            <button
              type="button"
              onClick={() => setInspectedDoc(null)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 dark:border-navy-700 dark:text-slate-400 dark:hover:bg-navy-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {chunksLoading ? (
            <LoadingState message="Loading extracted chunks..." />
          ) : (
            <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
              {chunks.map((chunk) => (
                <div
                  key={chunk.id}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-navy-800 dark:bg-navy-950/60"
                >
                  <div className="mb-1.5 flex items-center justify-between font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    <span>
                      Chunk #{chunk.chunk_index} • Page {chunk.page_number} • ~
                      {chunk.token_estimate} tokens
                    </span>
                    <StatusBadge
                      status={chunk.has_embedding ? "indexed" : "failed"}
                      label={chunk.has_embedding ? "Embedded" : "Missing Vector"}
                    />
                  </div>
                  <p className="whitespace-pre-wrap leading-relaxed text-slate-700 dark:text-slate-300">
                    {chunk.content}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

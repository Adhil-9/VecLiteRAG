import { apiClient } from "./client";
import type {
  DocumentChunkRecord,
  DocumentRecord,
  RAGConfig,
  SimilaritySearchResponse,
  VectorStoreSummary,
} from "../types/documents";

export async function fetchDocuments(): Promise<DocumentRecord[]> {
  const response = await apiClient.get<DocumentRecord[]>("/documents/");
  return response.data;
}

export async function uploadDocument(
  file: File,
  title: string,
  onProgress?: (percent: number) => void
): Promise<DocumentRecord> {
  const formData = new FormData();
  formData.append("file", file);
  if (title.trim()) {
    formData.append("title", title.trim());
  }

  const response = await apiClient.post<DocumentRecord>("/documents/", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    timeout: 180000,
    onUploadProgress: (event) => {
      if (event.total && onProgress) {
        const pct = Math.min(100, Math.round((event.loaded * 100) / event.total));
        onProgress(pct);
      }
    },
  });
  return response.data;
}

export async function reprocessDocument(documentId: string): Promise<DocumentRecord> {
  const response = await apiClient.post<DocumentRecord>(
    `/documents/${documentId}/reprocess/`,
    {},
    { timeout: 180000 }
  );
  return response.data;
}

export async function deleteDocument(documentId: string): Promise<void> {
  await apiClient.delete(`/documents/${documentId}/`);
}

export async function fetchDocumentChunks(
  documentId: string
): Promise<DocumentChunkRecord[]> {
  const response = await apiClient.get<DocumentChunkRecord[]>(
    `/documents/${documentId}/chunks/`
  );
  return response.data;
}

export async function fetchVectorStoreSummary(): Promise<VectorStoreSummary> {
  const response = await apiClient.get<VectorStoreSummary>("/rag/vectors/");
  return response.data;
}

export async function searchVectorStore(
  query: string,
  topK?: number
): Promise<SimilaritySearchResponse> {
  const response = await apiClient.post<SimilaritySearchResponse>(
    "/rag/search/",
    { query, top_k: topK },
    { timeout: 120000 }
  );
  return response.data;
}

export async function fetchRAGConfig(): Promise<RAGConfig> {
  const response = await apiClient.get<RAGConfig>("/rag/config/");
  return response.data;
}

export async function updateRAGConfig(
  payload: Partial<Omit<RAGConfig, "updated_at">>
): Promise<RAGConfig> {
  const response = await apiClient.patch<RAGConfig>("/rag/config/", payload);
  return response.data;
}

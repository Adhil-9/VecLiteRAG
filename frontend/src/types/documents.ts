export type DocumentStatus = "uploaded" | "processing" | "indexed" | "failed";

export interface DocumentRecord {
  id: string;
  title: string;
  file_size_bytes: number;
  page_count: number;
  chunk_count: number;
  status: DocumentStatus;
  embedding_model: string;
  error_message: string;
  processing_time_ms: number | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentChunkRecord {
  id: string;
  chunk_index: number;
  page_number: number;
  content: string;
  token_estimate: number;
  has_embedding: boolean;
  created_at: string;
}

export interface VectorChunkPreview {
  id: string;
  document_id: string;
  document_title: string;
  chunk_index: number;
  page_number: number;
  token_estimate: number;
  has_embedding: boolean;
  content_preview: string;
  created_at: string;
}

export interface VectorStoreSummary {
  total_documents: number;
  indexed_documents: number;
  total_chunks: number;
  embedded_chunks: number;
  embedding_model: string;
  llm_model: string;
  embedding_dimensions: number;
  vector_backend?: string;
  recent_chunks: VectorChunkPreview[];
}

export interface RAGConfig {
  embedding_model: string;
  llm_model: string;
  chunk_size: number;
  chunk_overlap: number;
  default_top_k: number;
  temperature: number;
  updated_at: string;
}

export interface RetrievedChunk {
  chunk_id: string;
  document_id: string;
  document_title: string;
  page_number: number;
  chunk_index: number;
  similarity_score: number;
  content: string;
}

export interface SourceReference {
  source_number: number;
  chunk_id: string;
  document_id: string;
  document_title: string;
  page_number: number;
  chunk_index: number;
  similarity_score: number;
  excerpt: string;
}

export interface SimilaritySearchResponse {
  query: string;
  top_k: number;
  embedding_model: string;
  vector_backend: string;
  embedding_time_ms: number;
  retrieval_time_ms: number;
  results: RetrievedChunk[];
}

export interface RAGQueryResponse {
  query: string;
  answer: string | null;
  sources: SourceReference[];
  retrieved_chunks: RetrievedChunk[];
  top_k: number;
  embedding_model: string;
  llm_model: string;
  vector_backend: string;
  timings: {
    embedding_time_ms: number;
    retrieval_time_ms: number;
    llm_time_ms: number;
    total_time_ms: number;
  };
}

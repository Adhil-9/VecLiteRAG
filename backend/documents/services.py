"""Business logic for PDF validation, PyMuPDF extraction, chunking, and embedding storage."""

from pathlib import Path
import time
from typing import Any
import pymupdf
from django.conf import settings
from django.db import transaction
from django.shortcuts import get_object_or_404
from langchain_text_splitters import RecursiveCharacterTextSplitter
from rest_framework.exceptions import ValidationError

from config.responses import build_module_status
from documents.models import Document, DocumentChunk
from optimizer.services import invalidate_user_cache
from rag_engine.services import (
    EmbeddingGenerationError,
    generate_embeddings,
    get_or_create_rag_config,
)


def validate_pdf_upload(uploaded_file: Any) -> None:
    """Validate uploaded file extension, size, PDF header, and readable structure."""
    filename = getattr(uploaded_file, "name", "") or ""
    if not filename.lower().endswith(".pdf"):
        raise ValidationError({"file": "Only .pdf files are supported."})

    max_mb = getattr(settings, "PDF_MAX_UPLOAD_SIZE_MB", 25)
    max_bytes = max_mb * 1024 * 1024
    file_size = getattr(uploaded_file, "size", 0) or 0
    if file_size <= 0:
        raise ValidationError({"file": "Uploaded PDF file is empty."})
    if file_size > max_bytes:
        raise ValidationError(
            {"file": f"PDF exceeds maximum allowed size of {max_mb} MB."}
        )

    raw_bytes = uploaded_file.read()
    uploaded_file.seek(0)
    if not raw_bytes.startswith(b"%PDF-"):
        raise ValidationError({"file": "Invalid PDF file signature."})

    try:
        with pymupdf.open(stream=raw_bytes, filetype="pdf") as pdf_doc:
            if pdf_doc.page_count == 0:
                raise ValidationError({"file": "The uploaded PDF contains zero pages."})
    except ValidationError:
        raise
    except Exception as exc:
        raise ValidationError({"file": f"Corrupted or unreadable PDF: {exc}"}) from exc


def extract_pages_from_pdf(file_path: str) -> tuple[int, list[tuple[int, str]]]:
    """Extract non-empty text per 1-based page from a PDF using PyMuPDF."""
    pages: list[tuple[int, str]] = []
    with pymupdf.open(file_path) as pdf_doc:
        total_pages = pdf_doc.page_count
        for index in range(total_pages):
            text = (pdf_doc[index].get_text("text") or "").strip()
            if text:
                pages.append((index + 1, text))
    return total_pages, pages


def chunk_extracted_pages(
    pages: list[tuple[int, str]],
    chunk_size: int | None = None,
    chunk_overlap: int | None = None,
) -> list[dict[str, Any]]:
    """Split extracted PDF pages into overlapping chunks preserving page numbers."""
    resolved_size = chunk_size or getattr(settings, "RAG_CHUNK_SIZE", 800)
    resolved_overlap = chunk_overlap or getattr(settings, "RAG_CHUNK_OVERLAP", 150)

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=resolved_size,
        chunk_overlap=resolved_overlap,
        separators=["\n\n", "\n", ". ", " ", ""],
    )

    chunks: list[dict[str, Any]] = []
    chunk_index = 0
    for page_number, page_text in pages:
        splits = splitter.split_text(page_text)
        for split_text in splits:
            cleaned = split_text.strip()
            if not cleaned:
                continue
            chunks.append(
                {
                    "chunk_index": chunk_index,
                    "page_number": page_number,
                    "content": cleaned,
                    "token_estimate": max(1, len(cleaned.split())),
                }
            )
            chunk_index += 1
    return chunks


def process_document(document: Document) -> Document:
    """Run extraction, chunking, and Nomic embedding storage for a Document."""
    started = time.perf_counter()
    document.status = Document.STATUS_PROCESSING
    document.error_message = ""
    document.save(update_fields=["status", "error_message", "updated_at"])

    rag_config = get_or_create_rag_config(document.user)
    embed_model = rag_config.embedding_model

    try:
        total_pages, pages = extract_pages_from_pdf(document.file.path)
        if not pages:
            raise ValueError("No extractable text found in PDF pages.")

        chunk_dicts = chunk_extracted_pages(
            pages,
            chunk_size=rag_config.chunk_size,
            chunk_overlap=rag_config.chunk_overlap,
        )
        if not chunk_dicts:
            raise ValueError("Document chunking produced zero chunks.")

        vectors = generate_embeddings(
            [item["content"] for item in chunk_dicts],
            model=embed_model,
        )

        with transaction.atomic():
            DocumentChunk.objects.filter(document=document).delete()
            chunk_objects = [
                DocumentChunk(
                    document=document,
                    user=document.user,
                    chunk_index=item["chunk_index"],
                    page_number=item["page_number"],
                    content=item["content"],
                    token_estimate=item["token_estimate"],
                    embedding=vector,
                )
                for item, vector in zip(chunk_dicts, vectors)
            ]
            DocumentChunk.objects.bulk_create(chunk_objects)

            document.page_count = total_pages
            document.chunk_count = len(chunk_objects)
            document.embedding_model = embed_model
            document.status = Document.STATUS_INDEXED
            document.error_message = ""
            document.processing_time_ms = round(
                (time.perf_counter() - started) * 1000.0, 2
            )
            document.save()

        invalidate_user_cache(document.user_id)

    except (ValueError, EmbeddingGenerationError, Exception) as exc:
        document.status = Document.STATUS_FAILED
        document.error_message = str(exc)
        document.processing_time_ms = round((time.perf_counter() - started) * 1000.0, 2)
        document.save(
            update_fields=["status", "error_message", "processing_time_ms", "updated_at"]
        )

    return document


def upload_and_index_document(
    user: Any,
    uploaded_file: Any,
    title: str | None = None,
) -> Document:
    """Validate an uploaded PDF, persist the Document record, and run indexing."""
    validate_pdf_upload(uploaded_file)

    resolved_title = (title or "").strip() or Path(uploaded_file.name).name
    document = Document.objects.create(
        user=user,
        title=resolved_title,
        file=uploaded_file,
        file_size_bytes=uploaded_file.size,
        status=Document.STATUS_UPLOADED,
    )
    return process_document(document)


def list_user_documents(user: Any):
    """Return documents owned by the authenticated user."""
    return Document.objects.filter(user=user)


def get_user_document(user: Any, document_id: Any) -> Document:
    """Fetch a single document owned by the authenticated user."""
    return get_object_or_404(Document, id=document_id, user=user)


def list_document_chunks(user: Any, document_id: Any):
    """Return ordered chunks belonging to a user's document."""
    document = get_user_document(user, document_id)
    return DocumentChunk.objects.filter(document=document, user=user)


def reprocess_user_document(user: Any, document_id: Any) -> Document:
    """Re-run extraction, chunking, and embedding generation for a user's document."""
    document = get_user_document(user, document_id)
    return process_document(document)


def delete_user_document(user: Any, document_id: Any) -> None:
    """Delete a user's document, its stored PDF file, and its indexed chunks."""
    document = get_user_document(user, document_id)
    user_id = document.user_id
    if document.file:
        document.file.delete(save=False)
    document.delete()
    invalidate_user_cache(user_id)


def get_documents_module_status() -> dict[str, Any]:
    """Return readiness status for the documents module."""
    return build_module_status(
        module="documents",
        phase=3,
        summary="PDF upload, PyMuPDF extraction, LangChain chunking, and Nomic embedding storage are active.",
        capabilities=[
            "PDF signature, size & page validation",
            "PyMuPDF page-level text extraction",
            "RecursiveCharacterTextSplitter chunking",
            "DocumentChunk PGVector embedding persistence",
        ],
        status="healthy",
    )

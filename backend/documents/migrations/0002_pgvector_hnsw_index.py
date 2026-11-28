"""Add PGVector HNSW cosine index on DocumentChunk.embedding when using PostgreSQL."""

from django.db import migrations


def create_hnsw_index(apps, schema_editor) -> None:
    """Create HNSW vector_cosine_ops index on PostgreSQL databases."""
    if schema_editor.connection.vendor == "postgresql":
        schema_editor.execute(
            "CREATE INDEX IF NOT EXISTS documents_chunk_embedding_hnsw_idx "
            "ON documents_documentchunk USING hnsw (embedding vector_cosine_ops);"
        )


def drop_hnsw_index(apps, schema_editor) -> None:
    """Drop HNSW index on reverse migration in PostgreSQL."""
    if schema_editor.connection.vendor == "postgresql":
        schema_editor.execute(
            "DROP INDEX IF EXISTS documents_chunk_embedding_hnsw_idx;"
        )


class Migration(migrations.Migration):
    """Create PGVector HNSW index for fast cosine similarity search."""

    dependencies = [
        ("documents", "0001_initial"),
        ("rag_engine", "0001_enable_pgvector"),
    ]

    operations = [
        migrations.RunPython(create_hnsw_index, drop_hnsw_index),
    ]

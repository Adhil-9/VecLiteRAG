"""Enable the pgvector extension when running against PostgreSQL."""

from django.db import migrations


def enable_pgvector(apps, schema_editor) -> None:
    """Create the PostgreSQL vector extension if using PostgreSQL."""
    if schema_editor.connection.vendor == "postgresql":
        schema_editor.execute("CREATE EXTENSION IF NOT EXISTS vector;")


def noop_reverse(apps, schema_editor) -> None:
    """Leave pgvector extension intact on reverse migrations."""


class Migration(migrations.Migration):
    """Ensure pgvector extension is enabled on PostgreSQL databases."""

    initial = True
    dependencies = []

    operations = [
        migrations.RunPython(enable_pgvector, noop_reverse),
    ]

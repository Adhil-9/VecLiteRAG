"""Shared API response helpers for VecLiteRAG modules."""

from datetime import datetime, timezone
from typing import Any


def build_module_status(
    module: str,
    phase: int,
    summary: str,
    capabilities: list[str],
    status: str = "initialized",
) -> dict[str, Any]:
    """Return a standardized status payload for a domain module."""
    return {
        "module": module,
        "status": status,
        "target_phase": phase,
        "summary": summary,
        "capabilities": capabilities,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }

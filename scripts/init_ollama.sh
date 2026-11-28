#!/usr/bin/env bash
set -euo pipefail

EMBED_MODEL="${OLLAMA_EMBED_MODEL:-nomic-embed-text}"
LLM_MODEL="${OLLAMA_LLM_MODEL:-qwen2.5:1.5b}"

echo "Pulling embedding model: $EMBED_MODEL"
docker compose exec ollama ollama pull "$EMBED_MODEL"

echo "Pulling LLM model: $LLM_MODEL"
docker compose exec ollama ollama pull "$LLM_MODEL"

echo "Installed Ollama models:"
docker compose exec ollama ollama list

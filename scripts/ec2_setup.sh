#!/usr/bin/env bash
set -euo pipefail

# Ubuntu 22.04 / 24.04 EC2 bootstrap script for VecLiteRAG
echo "Updating system packages..."
sudo apt-get update -y
sudo apt-get install -y ca-certificates curl gnupg lsb-release git

if ! command -v docker >/dev/null 2>&1; then
  echo "Installing Docker Engine & Compose plugin..."
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker "$USER"
fi

echo "Docker version:"
docker --version
docker compose version

echo "Bootstrap complete. Log out and back in if Docker group permissions were just added."
echo "Next steps:"
echo "  1. cp .env.docker.example .env && nano .env"
echo "  2. docker compose up -d --build"
echo "  3. bash scripts/init_ollama.sh"

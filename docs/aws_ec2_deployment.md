# AWS EC2 Deployment Guide for VecLiteRAG

This guide walks through deploying **VecLiteRAG** on an AWS EC2 instance using **Docker** and **Docker Compose**.

## 1. Recommended EC2 Instance & Storage

- **OS:** Ubuntu Server 24.04 LTS (64-bit x86)
- **Instance Type:**
  - `t3.large` (2 vCPU, 8 GB RAM) recommended for running PostgreSQL + PGVector, Redis, Django/Gunicorn, React/Nginx, and Ollama (`nomic-embed-text` + `qwen2.5:1.5b`) together.
  - `g4dn.xlarge` optional if GPU acceleration for Ollama is desired.
- **EBS Storage:** At least **30 GB gp3** (to store Docker images, Ollama model weights, PostgreSQL PGVector data, and uploaded PDFs).

## 2. Security Group Inbound Rules

| Type | Protocol | Port | Source | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| SSH | TCP | 22 | Your IP | Server administration |
| HTTP | TCP | 80 | `0.0.0.0/0` | Web UI & `/api` reverse proxy |
| HTTPS | TCP | 443 | `0.0.0.0/0` | Optional TLS (with domain + Certbot) |

*(Ports `5432`, `6379`, and `11434` do **not** need to be exposed publicly.)*

## 3. Server Setup

SSH into your EC2 instance, clone the repository, and run the bootstrap script:

```bash
git clone <your-repo-url> VecLiteRAG
cd VecLiteRAG
bash scripts/ec2_setup.sh
newgrp docker
```

## 4. Configure Environment Variables

```bash
cp .env.docker.example .env
```

Edit `.env` and replace:
- `DJANGO_SECRET_KEY`: generate with `python3 -c "import secrets; print(secrets.token_urlsafe(50))"`
- `DJANGO_ALLOWED_HOSTS`: `localhost,127.0.0.1,<EC2_PUBLIC_IP>,<YOUR_DOMAIN>`
- `CORS_ALLOWED_ORIGINS`: `http://<EC2_PUBLIC_IP>` (or `https://<YOUR_DOMAIN>`)
- `CSRF_TRUSTED_ORIGINS`: `http://<EC2_PUBLIC_IP>` (or `https://<YOUR_DOMAIN>`)
- `POSTGRES_PASSWORD`: strong database password

## 5. Launch Stack & Pull Ollama Models

```bash
docker compose up -d --build
bash scripts/init_ollama.sh
```

Verify all containers are healthy:

```bash
docker compose ps
curl -s http://localhost/api/v1/health/
```

## 6. Post-Deployment Verification

1. Open `http://<EC2_PUBLIC_IP>` in your browser.
2. Register an account and verify `API Connected` and `PGVector` status in **Settings**.
3. Upload a sample PDF in **Documents** and verify `Indexed` status.
4. Test **AI Chat** twice with the same question to verify `Cache Miss` -> `Cache Hit` in Redis.
5. Run a **Traditional RAG vs VecLiteRAG** benchmark in **Performance Analytics**.

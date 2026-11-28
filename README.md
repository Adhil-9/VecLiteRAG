# VecLiteRAG

**VecLiteRAG: Design and Development of an Adaptive, Latency-Aware Resource Optimization Framework for High-Performance Retrieval-Augmented Generation (RAG) Systems.**

## 1. Project Overview

VecLiteRAG is a full-stack, production-style AI web application for document-grounded PDF question answering with source citations and an adaptive optimization engine powered by:

- **Redis Query Caching:** Normalized query fingerprinting, TTL expiration, hit/miss tracking, and automatic invalidation on document changes.
- **Rule-Based Adaptive Top-K Retrieval:** Dynamically scales retrieved chunks (`5` under normal load, `3` under moderate load, `2` under high load) using configurable CPU and latency thresholds.
- **Per-Stage Latency Monitoring:** Measures embedding, PGVector retrieval, LLM generation, and total query time via `time.perf_counter()`, plus P50/P95 percentiles and throughput (RPS).
- **Live Resource Telemetry:** Samples host CPU, RAM %, and available memory using `psutil`.
- **Comparative Benchmarking:** Runs identical query sets through **Traditional RAG** (fixed Top-K, no cache, no adaptive optimization) vs **VecLiteRAG** and records actual measured results.

## 2. Technology Stack

- **Frontend:** React 18, Vite, TypeScript, Tailwind CSS, Recharts, Lucide React, Axios
- **Backend:** Python, Django, Django REST Framework, SimpleJWT, Gunicorn, WhiteNoise
- **AI & Vector Pipeline:** PyMuPDF, LangChain (`RecursiveCharacterTextSplitter`), Ollama (`qwen2.5:1.5b`, `nomic-embed-text`), PostgreSQL + PGVector (HNSW cosine index)
- **Optimization & Monitoring:** Redis, `psutil`, `time.perf_counter()`
- **Deployment:** Docker, Docker Compose, Nginx, AWS EC2

## 3. Architecture & Project Structure

```
VecLiteRAG/
├── backend/
│   ├── config/          # Django settings, database parser, root URLs, WSGI/ASGI
│   ├── accounts/        # Custom User model, registration, login, JWT refresh/blacklist
│   ├── documents/       # PDF validation, PyMuPDF extraction, chunking, PGVector HNSW
│   ├── rag_engine/      # Nomic embeddings, PGVector cosine search, Ollama Qwen 2.5
│   ├── optimizer/       # Adaptive Top-K policy, Redis caching, psutil, OptimizationLog
│   ├── analytics/       # Overview KPIs, QueryMetric, P50/P95, ResourceSample, Benchmarks
│   ├── chat/            # Multi-turn Conversation & ChatMessage persistence
│   ├── entrypoint.sh
│   ├── manage.py
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── api/         # Axios client with JWT interceptors & domain API clients
│   │   ├── components/  # Reusable layout, cards, badges, Recharts & benchmark UI
│   │   ├── context/     # AuthContext & ThemeContext (dark default + light toggle)
│   │   ├── pages/       # Overview, AI Chat, Documents, Vector DB, Analytics, Optimizer, History, Settings
│   │   └── types/       # TypeScript contracts
│   ├── package.json
│   └── .env.example
├── docker/              # backend.Dockerfile, frontend.Dockerfile, nginx.conf, postgres-init.sql
├── docs/                # aws_ec2_deployment.md
├── scripts/             # ec2_setup.sh, init_ollama.sh
├── docker-compose.yml
├── .env.docker.example
└── README.md
```

## 4. Quick Start with Docker Compose (Recommended)

```bash
cp .env.docker.example .env
docker compose up -d --build
bash scripts/init_ollama.sh
```

Then open `http://localhost` (or your EC2 public IP).

## 5. Local Development Setup

### Backend (Django + DRF)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python manage.py migrate
python manage.py test
python manage.py runserver 0.0.0.0:8000
```

*(Configure `DATABASE_URL` in `backend/.env` for PostgreSQL + PGVector and `REDIS_URL` for Redis; when `DATABASE_URL` is omitted locally, Django falls back to SQLite for offline development and unit tests.)*

### Frontend (React + Vite + TypeScript)

```bash
cd frontend
cp .env.example .env
npm install
npm run build
npm run dev
```

Open `http://localhost:5173`.

## 6. Key REST API Endpoints (`/api/v1`)

- **Health:** `GET /health/`
- **Accounts (JWT):** `POST /accounts/register/`, `POST /accounts/login/`, `POST /accounts/token/refresh/`, `POST /accounts/logout/`, `GET, PATCH /accounts/me/`
- **Documents:** `GET, POST /documents/`, `GET, DELETE /documents/<id>/`, `POST /documents/<id>/reprocess/`, `GET /documents/<id>/chunks/`
- **RAG Engine:** `GET /rag/vectors/`, `GET, PATCH /rag/config/`, `POST /rag/search/`, `POST /rag/query/`, `GET /rag/ollama-status/`
- **Chat:** `GET, POST /chat/conversations/`, `GET, DELETE /chat/conversations/<id>/`, `POST /chat/send/`, `GET /chat/queries/`
- **Optimizer:** `GET /optimizer/state/`, `GET, PATCH /optimizer/policy/`, `POST /optimizer/evaluate/`, `GET /optimizer/logs/`, `POST /optimizer/cache/invalidate/`
- **Analytics & Benchmarks:** `GET /analytics/overview/`, `GET /analytics/summary/`, `GET /analytics/metrics/`, `GET, POST /analytics/resources/`, `GET, POST /analytics/benchmarks/`, `DELETE /analytics/benchmarks/<id>/`

## 7. AWS EC2 Deployment

See [docs/aws_ec2_deployment.md](docs/aws_ec2_deployment.md) for complete EC2 provisioning, security group rules, Docker Compose launch, Ollama model pulling, and verification instructions.

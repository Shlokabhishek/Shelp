# Student_Help ai — Student Support Triage & Routing Platform

**Problem Statement:** *01 Student Triage & Routing — Help students reach the right support quickly.*  
**GitHub Repository:** [https://github.com/Shlokabhishek/Shelp](https://github.com/Shlokabhishek/Shelp)

Student_Help ai is a full-stack intelligent campus triage and routing platform that eliminates ticket ping-ponging across university support offices, enforces immediate safety & mental health crisis guardrails, resolves common issues in under 2 minutes via self-service deflection playbooks, and equips support agents with zero-repeat structured handoff briefs.

## Key Capabilities

1. **5-Stage Hybrid AI Triage Pipeline**
   - **Safety & Crisis Guardrail**: Immediate deterministic detection of self-harm, severe emotional distress, or physical threats, elevating to `P1` (15-minute SLA) with 24/7 confidential hotlines (988, Campus Crisis Clinician, Campus Public Safety).
   - **Structured Entity Extraction**: Automatically extracts course codes (`CS 301`), dollar amounts (`$3,200`), deadlines (`in 20 minutes`, `by 5pm today`), campus systems (`Duo MFA`, `Canvas`, `FAFSA`, `I-20`), and residence halls.
   - **Dual-Layer Semantic + Ontology Routing**: Supports Live LLM routing (ZhipuAI GLM-4 / Z.AI / any OpenAI-compatible API) paired with a fast, deterministic **Hybrid TF-IDF + Weighted Campus Ontology Engine** across **10 campus departments**—including **co-routing** for multi-department issues (e.g., missing Financial Aid scholarship + Bursar tuition hold).
   - **Interactive 1-Click Clarification**: Ambiguous inquiries (e.g., *"My portal is not working"*) trigger contextual quick-reply chips to resolve routing without back-and-forth emails.
   - **Self-Service Deflection Playbooks**: Actionable step-by-step fixes for Duo MFA bypass, password resets, Eduroam Wi-Fi, transcripts, 1098-T forms, payment plans, and I-20 travel signatures.

2. **Three Integrated Workspaces**
   - **Student Help Desk**: Plain-language intake, 6 one-click demo scenarios, live reasoning trace, interactive clarification, and instant self-service resolution.
   - **Triage Queue (Agent Console)**: ServiceNow-inspired queue with SLA priority filters (`P1`–`P4`), AI Agent Handoff Briefs, human-in-the-loop re-routing, and routing accuracy feedback.
   - **Routing Intelligence (Analytics)**: Real-time KPIs, deflection rate, staff hours saved, department workload distribution, and routing accuracy metrics.

## Tech Stack
- **Backend**: Python, FastAPI, Pydantic v2, SQLite, HTTPX, Pytest
- **Frontend**: React 18, TypeScript, Vite, Lucide Icons

## Quick Start

### 1. Configure Environment
Copy `.env.example` to `.env` and set your LLM provider credentials (optional—the Hybrid Local NLP engine operates even without an external LLM key):
```bash
cp .env.example .env
```

### 2. Run Backend
```powershell
backend\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

### 3. Run Frontend (Dev) or Serve Production Build
Because `frontend/dist` is built, FastAPI automatically serves the full application on `http://127.0.0.1:8000`!
For frontend hot-reload development:
```powershell
cd frontend
npm run dev
```

### 4. Run Tests
```powershell
backend\.venv\Scripts\python.exe -m pytest backend\tests\test_triage.py -v
```

### 5. Deploy on Vercel (Multi-Service Project)
This repo includes [`vercel.json`](./vercel.json) configured with two Vercel Services:
- `backend` (`root: "backend"`, `framework: "fastapi"`, `entrypoint: "main:app"`) — routed at `/api/(.*)`
- `frontend` (`root: "frontend"`, `framework: "vite"`) — routed at `/(.*)`

Set these Environment Variables in your Vercel Project Settings:
- `LLM_API_KEY`
- `LLM_BASE_URL` (e.g. `https://openrouter.ai/api/v1`)
- `LLM_MODEL` (e.g. `openai/gpt-4o`)
- `LLM_AUTH_MODE` (`bearer`)

Run locally with Vercel Services:
```powershell
vercel dev
```
Deploy after logging in (`vercel login`):
```powershell
vercel --prod
```

"""Async LLM Client supporting ZhipuAI / Z.AI (GLM-4 / GLM-4.5) and OpenAI-compatible APIs."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import re
import time
from typing import Any

import httpx

from .catalog import DEPARTMENTS
from .config import settings
from .models import StudentContext


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def build_zhipu_jwt(api_key: str, ttl_seconds: int = 3600) -> str | None:
    """Generate an HS256 JWT token for ZhipuAI keys formatted as '<id>.<secret>'."""
    if "." not in api_key:
        return None
    parts = api_key.split(".", 1)
    kid, secret = parts[0].strip(), parts[1].strip()
    if not kid or not secret:
        return None
    now_ms = int(time.time() * 1000)
    header = _b64url(json.dumps({"alg": "HS256", "sign_type": "SIGN"}, separators=(",", ":")).encode())
    payload = _b64url(
        json.dumps({"api_key": kid, "exp": now_ms + ttl_seconds * 1000, "timestamp": now_ms}, separators=(",", ":")).encode()
    )
    signing_input = f"{header}.{payload}".encode("ascii")
    sig = _b64url(hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest())
    return f"{header}.{payload}.{sig}"


def _build_system_prompt() -> str:
    dept_lines = "\n".join(
        f"- {d.id}: {d.name} ({d.queue_code}) | Who to contact: {d.primary_contact_role} — {d.tagline}"
        for d in DEPARTMENTS.values()
    )
    return f"""You are Student_Help ai, an expert university student support triage and routing engine.
Your job is to classify a student's free-text inquiry, detect safety/crisis risk, assign priority, extract structured entities, and return STRICT JSON.

Available Campus Support Departments (use exact `department_id` values):
{dept_lines}

Priority Levels:
- P1 (15 min SLA): Immediate safety/self-harm crisis, active exam/quiz lockout within 2 hours, classes being dropped today, dorm flood/no heat.
- P2 (2 hour SLA): Urgent deadline (today/tomorrow/this week), visa/I-20 travel within 14 days, financial hold, dorm mold/leak/roommate crisis, acute anxiety/distress.
- P3 (24 hour SLA): Standard academic advising, transcripts, course add/drop, accommodations, general billing questions.
- P4 (72 hour SLA): Non-urgent general questions.

Return ONLY valid JSON with this exact schema:
{{
  "primary_department_id": "<one of the department IDs above>",
  "secondary_department_ids": ["<optional 0-2 co-routing department IDs>"],
  "priority": "P1" | "P2" | "P3" | "P4",
  "confidence": 0.0 to 1.0,
  "summary": "<concise 8-14 word ticket title>",
  "student_response": "<empathetic, clear 2-3 sentence message telling the student where they are routed and next steps>",
  "routing_rationale": "<1-2 sentence explanation of why this department and priority were chosen>",
  "agent_handoff_brief": ["<bullet 1>", "<bullet 2>", "<bullet 3>"],
  "issue_breakdown": [
    {{
      "category": "<Academic | Financial | Technical | Housing | Well-being | Immigration | Safety | Accessibility>",
      "issue": "<short description of this sub-issue>",
      "urgency": "<Immediate | Within 48 Hours | This Week | Routine>",
      "department_id": "<matching department_id>",
      "what_they_can_do": "<specific concrete action this office can take for the student>"
    }}
  ],
  "action_plan": [
    "<Step 1: immediate stabilization or check>",
    "<Step 2: gather exact required IDs/screenshots/documents>",
    "<Step 3: self-service or portal action to attempt immediately>",
    "<Step 4: primary office submission or outreach action>",
    "<Step 5: cross-department or instructor/advisor coordination if needed>",
    "<Step 6: escalation or follow-up check if no response within SLA>",
    "<Step 7: final verification / backup plan>"
  ],
  "documents_to_gather": ["<document, ID, or screenshot to prepare beforehand>"],
  "outreach_subject": "<clear email subject line>",
  "outreach_body": "<short, polite, ready-to-send email/message template with placeholders like [Student ID] if missing>",
  "needs_clarification": false,
  "clarification_question": null or "<1 short clarifying question if genuinely ambiguous>",
  "clarification_options": [{{"id": "opt1", "label": "<option>", "department_hint": "<dept_id>"}}]
}}"""


def _extract_json_block(raw_text: str) -> dict[str, Any] | None:
    cleaned = raw_text.strip()
    fence_match = re.search(r"```(?:json)?\s*(\{.*\})\s*```", cleaned, re.DOTALL)
    if fence_match:
        cleaned = fence_match.group(1)
    else:
        brace_match = re.search(r"\{.*\}", cleaned, re.DOTALL)
        if brace_match:
            cleaned = brace_match.group(0)
    try:
        parsed = json.loads(cleaned)
        if isinstance(parsed, dict) and parsed.get("primary_department_id") in DEPARTMENTS:
            return parsed
    except json.JSONDecodeError:
        return None
    return None


async def call_llm_triage(
    message: str,
    context: StudentContext,
    api_key: str | None = None,
    base_url: str | None = None,
    model: str | None = None,
    auth_mode: str | None = None,
) -> tuple[dict[str, Any] | None, str]:
    """Call configured LLM endpoint. Returns (parsed_json_or_none, status_detail)."""
    key = (api_key if api_key is not None else settings.llm_api_key).strip()
    url_base = (base_url if base_url is not None else settings.llm_base_url).strip().rstrip("/")
    mdl = (model if model is not None else settings.llm_model).strip()
    mode = (auth_mode if auth_mode is not None else settings.llm_auth_mode).strip().lower()

    if not key:
        return None, "No LLM API key configured; using Hybrid Local NLP Engine."

    token = key
    if mode == "jwt" or (mode == "auto" and "." in key and "bigmodel.cn" in url_base):
        # Try direct bearer first if z.ai, or JWT if bigmodel; actually BigModel accepts both raw key & JWT
        jwt_tok = build_zhipu_jwt(key)
        if mode == "jwt" and jwt_tok:
            token = jwt_tok

    endpoint = f"{url_base}/chat/completions"
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }
    if settings.llm_http_referer:
        headers["HTTP-Referer"] = settings.llm_http_referer
    if settings.llm_app_title:
        headers["X-Title"] = settings.llm_app_title

    user_prompt = (
        f"Student Profile: {context.student_type}, Location: {context.campus_location or 'Main Campus'}, "
        f"Channel: {context.channel}\n"
        f"Student Inquiry: {message}"
    )
    payload: dict[str, Any] = {
        "model": mdl,
        "messages": [
            {"role": "system", "content": _build_system_prompt()},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": 0.15,
        "max_tokens": 1200,
    }
    if "openrouter.ai" in url_base or "openai.com" in url_base:
        payload["response_format"] = {"type": "json_object"}

    try:
        async with httpx.AsyncClient(timeout=settings.llm_timeout_seconds) as client:
            resp = await client.post(endpoint, headers=headers, json=payload)
            if resp.status_code == 401 and mode == "auto" and "." in key:
                # Retry once with HS256 JWT in case endpoint requires signed token
                jwt_tok = build_zhipu_jwt(key)
                if jwt_tok and jwt_tok != token:
                    headers["Authorization"] = f"Bearer {jwt_tok}"
                    resp = await client.post(endpoint, headers=headers, json=payload)

            if resp.status_code != 200:
                snippet = resp.text[:160].replace("\n", " ")
                return None, f"Upstream LLM HTTP {resp.status_code}: {snippet}"

            data = resp.json()
            content = data["choices"][0]["message"]["content"]
            parsed = _extract_json_block(content)
            if not parsed:
                return None, "Upstream LLM returned non-JSON or unknown department; verified with Hybrid Local NLP."
            return parsed, f"Live AI response from {mdl}"
    except httpx.TimeoutException:
        return None, f"Upstream LLM timed out after {settings.llm_timeout_seconds}s; served by Hybrid Local NLP."
    except Exception as exc:
        return None, f"Upstream LLM unreachable ({type(exc).__name__}); served by Hybrid Local NLP."


async def test_llm_connection(
    api_key: str | None = None,
    base_url: str | None = None,
    model: str | None = None,
    auth_mode: str | None = None,
) -> dict[str, Any]:
    """Lightweight connectivity probe used by Settings diagnostics."""
    key = (api_key if api_key is not None else settings.llm_api_key).strip()
    url_base = (base_url if base_url is not None else settings.llm_base_url).strip().rstrip("/")
    mdl = (model if model is not None else settings.llm_model).strip()
    mode = (auth_mode if auth_mode is not None else settings.llm_auth_mode).strip().lower()

    if not key:
        return {"ok": False, "status_code": 0, "detail": "API key is empty."}

    endpoint = f"{url_base}/chat/completions"
    token = build_zhipu_jwt(key) if (mode == "jwt" and "." in key) else key
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    if settings.llm_http_referer:
        headers["HTTP-Referer"] = settings.llm_http_referer
    if settings.llm_app_title:
        headers["X-Title"] = settings.llm_app_title
    payload = {
        "model": mdl,
        "messages": [{"role": "user", "content": "Reply with OK"}],
        "max_tokens": 8,
    }
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(endpoint, headers=headers, json=payload)
            if resp.status_code == 200:
                return {"ok": True, "status_code": 200, "detail": f"Connected to {mdl} at {url_base}"}
            return {"ok": False, "status_code": resp.status_code, "detail": resp.text[:200]}
    except Exception as exc:
        return {"ok": False, "status_code": 0, "detail": f"{type(exc).__name__}: {exc}"}

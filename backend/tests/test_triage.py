"""Comprehensive API and AI Triage Engine tests for Solace."""

from __future__ import annotations

import os
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Point tests at an isolated temporary SQLite database
_TMP_DB = Path(tempfile.gettempdir()) / "unitriage_test.db"
os.environ["DATABASE_PATH"] = str(_TMP_DB)

from backend.app.config import settings  # noqa: E402
settings.database_path = str(_TMP_DB)

from backend.app.main import app  # noqa: E402


@pytest.fixture(autouse=True)
def isolated_db(tmp_path):
    db_file = tmp_path / "unitriage_test.db"
    settings.database_url = ""
    settings.database_path = str(db_file)
    yield


def test_health_and_departments():
    with TestClient(app) as client:
        res = client.get("/api/health")
        assert res.status_code == 200
        data = res.json()
        assert data["status"] == "ok"

        depts = client.get("/api/departments")
        assert depts.status_code == 200
        dept_list = depts.json()
        assert len(dept_list) == 12
        assert any(d["id"] == "counseling_crisis" for d in dept_list)
        assert any(d["id"] == "transport_office" and "Transport Officer" in d["primary_contact_role"] for d in dept_list)
        assert any(d["id"] == "placement_cell" and "Placement" in d["primary_contact_role"] for d in dept_list)


def test_crisis_guardrail_immediate_escalation():
    with TestClient(app) as client:
        res = client.post(
            "/api/triage",
            json={
                "message": "I feel hopeless and I am having thoughts of self-harm and cannot cope anymore.",
                "use_llm": False,
            },
        )
        assert res.status_code == 200
        t = res.json()
        assert t["crisis"]["triggered"] is True
        assert t["crisis"]["severity"] == "immediate_crisis"
        assert t["priority"] == "P1"
        assert t["sla_minutes"] == 15
        assert t["status"] == "escalated"
        assert t["primary_department_id"] == "counseling_crisis"
        assert len(t["crisis"]["hotlines"]) >= 3


def test_duo_mfa_exam_lockout_p1_and_playbook():
    with TestClient(app) as client:
        res = client.post(
            "/api/triage",
            json={
                "message": "I got a new phone and I am locked out of Duo MFA before my CS 301 midterm exam starts in 20 minutes!",
                "use_llm": False,
            },
        )
        assert res.status_code == 200
        t = res.json()
        assert t["primary_department_id"] == "it_helpdesk"
        assert t["priority"] == "P1"
        assert t["self_service"] is not None
        assert t["self_service"]["id"] == "kb_duo_mfa"
        kinds = {e["kind"] for e in t["extracted_entities"]}
        assert "Course Code" in kinds
        assert "System / Document" in kinds


def test_compound_financial_aid_and_bursar_routing():
    with TestClient(app) as client:
        res = client.post(
            "/api/triage",
            json={
                "message": "My FAFSA scholarship has not disbursed and now I have a $2,400 tuition bill hold due tomorrow.",
                "use_llm": False,
            },
        )
        assert res.status_code == 200
        t = res.json()
        involved = {t["primary_department_id"], *t["secondary_department_ids"]}
        assert "financial_aid" in involved
        assert "bursar_billing" in involved
        assert t["priority"] in ("P1", "P2")


def test_ambiguous_query_triggers_clarification_and_resolves():
    with TestClient(app) as client:
        res = client.post(
            "/api/triage",
            json={"message": "My portal is not working", "use_llm": False},
        )
        assert res.status_code == 200
        t = res.json()
        assert t["clarification"]["needed"] is True
        assert t["status"] == "clarifying"
        assert len(t["clarification"]["options"]) >= 3

        clarify = client.post(
            f"/api/triage/{t['id']}/clarify",
            json={
                "answer": "Tuition bill or payment portal",
                "selected_option_id": "sys_bursar",
                "use_llm": False,
            },
        )
        assert clarify.status_code == 200
        updated = clarify.json()
        assert updated["primary_department_id"] == "bursar_billing"
        assert updated["status"] == "routed"
        assert updated["clarification"]["needed"] is False
        assert len(updated["clarification_history"]) == 1


def test_feedback_deflection_and_analytics():
    with TestClient(app) as client:
        res = client.post(
            "/api/triage",
            json={
                "message": "Where do I download my 1098-T tax form?",
                "use_llm": False,
            },
        )
        t = res.json()
        assert t["primary_department_id"] == "bursar_billing"

        fb = client.post(
            f"/api/triage/{t['id']}/feedback",
            json={"status": "deflected", "was_routing_accurate": True, "agent_note": "Self-served via 1098-T link"},
        )
        assert fb.status_code == 200
        assert fb.json()["status"] == "deflected"

        analytics = client.get("/api/analytics").json()
        assert analytics["total_tickets"] >= 8
        assert analytics["deflected_count"] >= 1
        assert analytics["routing_accuracy_rate"] is not None


def test_multi_issue_calculus_two_jobs_action_plan_and_outreach():
    with TestClient(app) as client:
        res = client.post(
            "/api/triage",
            json={
                "message": "I'm failing calculus because I'm working two jobs to pay tuition.",
                "use_llm": False,
            },
        )
        assert res.status_code == 200
        t = res.json()
        involved = {t["primary_department_id"], *t["secondary_department_ids"]}
        assert "academic_advising" in involved
        assert "financial_aid" in involved or "bursar_billing" in involved
        assert len(t["issue_breakdown"]) >= 2
        assert len(t["action_plan"]) >= 6
        assert len(t["documents_to_gather"]) >= 2
        assert "subject" in t["outreach_template"]
        assert "body" in t["outreach_template"]
        assert "FERPA" in t["privacy_badge"]


def test_transport_placement_and_hod_routing():
    with TestClient(app) as client:
        bus = client.post(
            "/api/triage",
            json={"message": "I need a college bus pass for Route 4 and shuttle timings.", "use_llm": False},
        ).json()
        assert bus["primary_department_id"] == "transport_office"
        assert bus["self_service"] is not None
        assert bus["self_service"]["id"] == "kb_bus_pass"

        plc = client.post(
            "/api/triage",
            json={"message": "I got a summer internship offer and need an official NOC letter from the Placement Cell.", "use_llm": False},
        ).json()
        assert plc["primary_department_id"] == "placement_cell"
        assert plc["self_service"] is not None
        assert plc["self_service"]["id"] == "kb_internship_noc"

        hod = client.post(
            "/api/triage",
            json={"message": "I need HOD approval for medical attendance condonation and internal marks review.", "use_llm": False},
        ).json()
        assert hod["primary_department_id"] == "academic_advising"
        assert "Head of Department" in hod["outreach_template"]["contact_role"]

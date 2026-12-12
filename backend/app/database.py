"""Persistence layer for Solace tickets and audit events (Postgres via DATABASE_URL or SQLite fallback)."""

from __future__ import annotations

import sqlite3
import ssl
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterator
from urllib.parse import unquote, urlparse

from .config import settings
from .models import AnalyticsSummary, StudentContext, TicketRecord


def _is_postgres() -> bool:
    url = (settings.database_url or "").strip().lower()
    return url.startswith("postgresql://") or url.startswith("postgres://")


def _q(sql: str) -> str:
    """Convert SQLite '?' placeholders to Postgres '%s' when using Postgres."""
    return sql.replace("?", "%s") if _is_postgres() else sql


class _PgResult:
    def __init__(self, cursor: Any) -> None:
        self._cursor = cursor
        self._cols = [d[0] for d in (cursor.description or [])]

    def fetchone(self) -> dict[str, Any] | None:
        row = self._cursor.fetchone()
        if row is None:
            return None
        return dict(zip(self._cols, row))

    def fetchall(self) -> list[dict[str, Any]]:
        rows = self._cursor.fetchall()
        return [dict(zip(self._cols, r)) for r in rows]


class _PgConnWrapper:
    def __init__(self, raw_conn: Any) -> None:
        self._conn = raw_conn

    def execute(self, sql: str, params: tuple[Any, ...] | list[Any] = ()) -> _PgResult:
        cur = self._conn.cursor()
        cur.execute(sql, tuple(params))
        return _PgResult(cur)

    def commit(self) -> None:
        self._conn.commit()

    def rollback(self) -> None:
        self._conn.rollback()

    def close(self) -> None:
        self._conn.close()


@contextmanager
def _get_conn() -> Iterator[Any]:
    if _is_postgres():
        import pg8000.dbapi

        parsed = urlparse(settings.database_url.strip())
        host = parsed.hostname or "localhost"
        port = parsed.port or 5432
        user = unquote(parsed.username or "postgres")
        password = unquote(parsed.password or "")
        database = (parsed.path or "/postgres").lstrip("/") or "postgres"

        ssl_ctx: ssl.SSLContext | None = None
        if host not in ("localhost", "127.0.0.1"):
            ssl_ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
            ssl_ctx.check_hostname = False
            ssl_ctx.verify_mode = ssl.CERT_NONE

        raw_conn = pg8000.dbapi.connect(
            user=user,
            password=password,
            host=host,
            port=port,
            database=database,
            ssl_context=ssl_ctx,
            timeout=10,
        )
        conn = _PgConnWrapper(raw_conn)
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()
    else:
        db_path = Path(settings.database_path)
        db_path.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(str(db_path), check_same_thread=False)
        conn.row_factory = sqlite3.Row
        try:
            yield conn
            conn.commit()
        finally:
            conn.close()


def init_db() -> None:
    with _get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS tickets (
                id TEXT PRIMARY KEY,
                ticket_number TEXT UNIQUE NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                primary_department_id TEXT NOT NULL,
                priority TEXT NOT NULL,
                status TEXT NOT NULL,
                confidence REAL NOT NULL,
                engine_used TEXT NOT NULL,
                was_overridden INTEGER NOT NULL DEFAULT 0,
                was_routing_accurate INTEGER,
                payload_json TEXT NOT NULL
            )
            """
        )
        conn.execute("CREATE INDEX IF NOT EXISTS idx_tickets_created ON tickets(created_at DESC)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_tickets_dept ON tickets(primary_department_id)")
        conn.commit()


def save_ticket(ticket: TicketRecord) -> TicketRecord:
    sql = _q(
        """
        INSERT INTO tickets (
            id, ticket_number, created_at, updated_at,
            primary_department_id, priority, status, confidence,
            engine_used, was_overridden, was_routing_accurate, payload_json
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
            updated_at = excluded.updated_at,
            primary_department_id = excluded.primary_department_id,
            priority = excluded.priority,
            status = excluded.status,
            confidence = excluded.confidence,
            engine_used = excluded.engine_used,
            was_overridden = excluded.was_overridden,
            was_routing_accurate = excluded.was_routing_accurate,
            payload_json = excluded.payload_json
        """
    )
    params = (
        ticket.id,
        ticket.ticket_number,
        ticket.created_at,
        ticket.updated_at,
        ticket.primary_department_id,
        ticket.priority,
        ticket.status,
        ticket.confidence,
        ticket.engine_used,
        1 if ticket.was_overridden else 0,
        None if ticket.was_routing_accurate is None else (1 if ticket.was_routing_accurate else 0),
        ticket.model_dump_json(),
    )
    with _get_conn() as conn:
        conn.execute(sql, params)
    return ticket


def get_ticket(ticket_id: str) -> TicketRecord | None:
    with _get_conn() as conn:
        row = conn.execute(_q("SELECT payload_json FROM tickets WHERE id = ?"), (ticket_id,)).fetchone()
        if not row:
            return None
        return TicketRecord.model_validate_json(row["payload_json"])


def list_tickets(
    department_id: str | None = None,
    priority: str | None = None,
    status: str | None = None,
    search: str | None = None,
    limit: int = 100,
) -> list[TicketRecord]:
    query = "SELECT payload_json FROM tickets WHERE 1=1"
    params: list[Any] = []
    if department_id and department_id != "all":
        query += " AND primary_department_id = ?"
        params.append(department_id)
    if priority and priority != "all":
        query += " AND priority = ?"
        params.append(priority)
    if status and status != "all":
        query += " AND status = ?"
        params.append(status)
    query += " ORDER BY created_at DESC LIMIT ?"
    params.append(limit)

    with _get_conn() as conn:
        rows = conn.execute(_q(query), tuple(params)).fetchall()

    tickets = [TicketRecord.model_validate_json(r["payload_json"]) for r in rows]
    if search and search.strip():
        needle = search.strip().lower()
        tickets = [
            t
            for t in tickets
            if needle in t.student_message.lower()
            or needle in t.summary.lower()
            or needle in t.ticket_number.lower()
            or needle in t.primary_department_name.lower()
            or needle in (t.student_context.student_name or "").lower()
        ]
    return tickets


def next_ticket_sequence() -> int:
    with _get_conn() as conn:
        row = conn.execute(
            "SELECT COALESCE(MAX(CAST(SUBSTR(ticket_number, 4) AS INTEGER)), 1000) + 1 AS next_seq "
            "FROM tickets WHERE ticket_number LIKE 'UT-%'"
        ).fetchone()
        return int(row["next_seq"]) if row else 1001


def compute_analytics() -> AnalyticsSummary:
    tickets = list_tickets(limit=500)
    total = len(tickets)
    if total == 0:
        return AnalyticsSummary(
            total_tickets=0,
            deflected_count=0,
            deflection_rate=0.0,
            escalated_count=0,
            p1_count=0,
            avg_confidence=0.0,
            avg_processing_ms=0,
            estimated_hours_saved=0.0,
            routing_accuracy_rate=None,
            reviewed_count=0,
            by_department=[],
            by_priority=[],
            by_status=[],
            by_engine=[],
        )

    deflected = sum(1 for t in tickets if t.status == "deflected")
    escalated = sum(1 for t in tickets if t.status == "escalated")
    p1_count = sum(1 for t in tickets if t.priority == "P1")
    avg_conf = round(sum(t.confidence for t in tickets) / total, 3)
    avg_ms = round(sum(t.processing_ms for t in tickets) / total)
    # Estimate ~18 mins saved per deflected ticket + ~6 mins saved per zero-bounce auto-routed ticket
    hours_saved = round((deflected * 18 + (total - deflected) * 6) / 60.0, 1)

    reviewed = [t for t in tickets if t.was_routing_accurate is not None]
    acc_rate = (
        round(sum(1 for t in reviewed if t.was_routing_accurate) / len(reviewed), 3)
        if reviewed
        else None
    )

    dept_counts: dict[str, dict[str, Any]] = {}
    prio_counts: dict[str, int] = {"P1": 0, "P2": 0, "P3": 0, "P4": 0}
    status_counts: dict[str, int] = {}
    engine_counts: dict[str, int] = {}

    for t in tickets:
        d = dept_counts.setdefault(
            t.primary_department_id,
            {
                "department_id": t.primary_department_id,
                "department_name": t.primary_department_name,
                "count": 0,
                "p1_count": 0,
                "avg_confidence": 0.0,
                "_conf_sum": 0.0,
            },
        )
        d["count"] += 1
        d["_conf_sum"] += t.confidence
        if t.priority == "P1":
            d["p1_count"] += 1

        prio_counts[t.priority] = prio_counts.get(t.priority, 0) + 1
        status_counts[t.status] = status_counts.get(t.status, 0) + 1
        engine_counts[t.engine_used] = engine_counts.get(t.engine_used, 0) + 1

    by_department = []
    for d in dept_counts.values():
        d["avg_confidence"] = round(d["_conf_sum"] / d["count"], 3)
        del d["_conf_sum"]
        by_department.append(d)
    by_department.sort(key=lambda x: x["count"], reverse=True)

    return AnalyticsSummary(
        total_tickets=total,
        deflected_count=deflected,
        deflection_rate=round(deflected / total, 3),
        escalated_count=escalated,
        p1_count=p1_count,
        avg_confidence=avg_conf,
        avg_processing_ms=avg_ms,
        estimated_hours_saved=hours_saved,
        routing_accuracy_rate=acc_rate,
        reviewed_count=len(reviewed),
        by_department=by_department,
        by_priority=[{"priority": k, "count": v} for k, v in prio_counts.items()],
        by_status=[{"status": k, "count": v} for k, v in status_counts.items()],
        by_engine=[{"engine": k, "count": v} for k, v in engine_counts.items()],
    )


def seed_initial_tickets_if_empty(triage_fn: Any) -> None:
    """Populate realistic sample campus tickets on first boot so Queue & Analytics are immediately rich."""
    with _get_conn() as conn:
        row = conn.execute("SELECT COUNT(*) AS cnt FROM tickets").fetchone()
        if row and row["cnt"] > 0:
            return

    samples = [
        (
            "My merit scholarship disappeared from my bill and I have a $3,200 tuition hold due by 5pm today before classes get dropped.",
            StudentContext(student_name="Maya Patel", student_id="S2049812", student_type="undergraduate", campus_location="Main Campus", channel="web_portal"),
            "routed",
            True,
            -42,
        ),
        (
            "I got a new iPhone and I'm locked out of Duo MFA right before my CS 301 midterm exam starts in 20 minutes!",
            StudentContext(student_name="Jordan Kim", student_id="S2091145", student_type="undergraduate", campus_location="Science Hall", channel="mobile_app"),
            "escalated",
            True,
            -18,
        ),
        (
            "Need an urgent I-20 travel signature on my F-1 visa because I am flying home next week.",
            StudentContext(student_name="Wei Chen", student_id="S2084410", student_type="international", campus_location="Main Campus", channel="web_portal"),
            "routed",
            True,
            -95,
        ),
        (
            "Where can I download my 1098-T tax form for last year? My parents need it today.",
            StudentContext(student_name="Elena Gomez", student_id="S2033190", student_type="undergraduate", campus_location="Main Campus", channel="chat"),
            "deflected",
            True,
            -130,
        ),
        (
            "There is black mold and a leaking ceiling pipe in my West Hall dorm room and it smells awful.",
            StudentContext(student_name="Marcus Brooks", student_id="S2077312", student_type="undergraduate", campus_location="West Hall", channel="mobile_app"),
            "routed",
            True,
            -210,
        ),
        (
            "I have ADHD documentation and need extended exam time accommodations before finals begin.",
            StudentContext(student_name="Chloe Bennett", student_id="S2065501", student_type="graduate", campus_location="Main Campus", channel="web_portal"),
            "resolved",
            True,
            -310,
        ),
        (
            "How do I get an official transcript sent to a summer internship employer?",
            StudentContext(student_name="Devon Ali", student_id="S2051290", student_type="undergraduate", campus_location="Online", channel="web_portal"),
            "deflected",
            True,
            -400,
        ),
    ]

    for idx, (msg, ctx, desired_status, accurate, mins_ago) in enumerate(samples):
        ticket = triage_fn(msg, ctx, idx + 1001)
        ts = (datetime.now(timezone.utc) + timedelta(minutes=mins_ago)).isoformat()
        due = (datetime.now(timezone.utc) + timedelta(minutes=mins_ago + ticket.sla_minutes)).isoformat()
        ticket.created_at = ts
        ticket.updated_at = ts
        ticket.sla_due_at = due
        ticket.status = desired_status  # type: ignore[assignment]
        ticket.was_routing_accurate = accurate
        try:
            save_ticket(ticket)
        except Exception:
            # Ignore unique-number race if another serverless instance seeded concurrently
            pass

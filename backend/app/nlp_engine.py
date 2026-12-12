"""Hybrid Local NLP Triage Engine: Crisis screening, TF-IDF + weighted ontology routing, entity extraction, and clarification."""

from __future__ import annotations

import math
import re
from collections import Counter
from typing import Any

from .catalog import CRISIS_HOTLINES, DEPARTMENTS, PLAYBOOKS, PRIORITY_SLA_MINUTES
from .models import (
    ClarificationOption,
    ClarificationPrompt,
    CrisisBanner,
    DepartmentScore,
    ExtractedEntity,
    PriorityLevel,
    SelfServicePlaybook,
    StudentContext,
)

# Immediate crisis / safety patterns (highest priority override)
IMMEDIATE_CRISIS_PATTERNS = [
    r"\b(kill\s+myself|end\s+my\s+life|want\s+to\s+die|suicid(e|al)|self[-\s]?harm|hurt\s+myself|cutting\s+myself)\b",
    r"\b(gun|weapon|bomb|active\s+shooter|immediate\s+danger|being\s+attacked|someone\s+is\s+chasing)\b",
    r"\b(sexually\s+assaulted|raped|domestic\s+violence)\b",
]

URGENT_CARE_PATTERNS = [
    r"\b(panic\s+attack|can'?t\s+breathe|breakdown|hopeless|severely\s+depressed|cannot\s+cope)\b",
    r"\b(stalking|stalker|threatening\s+me|unsafe\s+in\s+my\s+dorm|harassed)\b",
    r"\b(homeless|sleeping\s+in\s+my\s+car|kicked\s+out|evicted\s+tonight)\b",
]

P1_DEADLINE_PATTERNS = [
    r"\b(in\s+\d+\s*(min|mins|minutes)|exam\s+(starts|is\s+in|today|right\s+now)|locked\s+out.*exam|quiz\s+closes)\b",
    r"\b(dropped\s+for\s+nonpayment|classes\s+dropped\s+today|flooding|burst\s+pipe|no\s+heat|gas\s+leak)\b",
    r"\b(today\s+at\s+\d+|within\s+\d+\s*hours?|in\s+an\s+hour|right\s+now)\b",
]

P2_URGENCY_PATTERNS = [
    r"\b(tomorrow|tonight|this\s+week|next\s+week|friday|deadline|urgent|asap|immediately|hold\s+on\s+my\s+account)\b",
    r"\b(midterm|finals|flight|departing|expir(ing|es)|mold|black\s+mold|leak|broken\s+lock)\b",
]

STOPWORDS = {
    "i", "me", "my", "we", "our", "the", "a", "an", "and", "or", "but", "to", "for", "of", "in",
    "on", "at", "with", "is", "are", "was", "were", "be", "been", "am", "have", "has", "had",
    "do", "does", "did", "can", "could", "will", "would", "should", "not", "no", "it", "this",
    "that", "from", "about", "into", "before", "after", "please", "help", "need", "want", "get",
}


def _tokenize(text: str) -> list[str]:
    tokens = re.findall(r"[a-z0-9]+(?:-[a-z0-9]+)?", text.lower())
    return [t for t in tokens if t not in STOPWORDS and len(t) > 1]


def _build_idf() -> dict[str, float]:
    docs: list[set[str]] = []
    for dept in DEPARTMENTS.values():
        corpus_text = " ".join(dept.sample_documents) + " " + " ".join(dept.capabilities) + " " + dept.tagline
        docs.append(set(_tokenize(corpus_text)))
    n_docs = len(docs)
    df: Counter[str] = Counter()
    for doc_tokens in docs:
        for tok in doc_tokens:
            df[tok] += 1
    return {tok: math.log((1 + n_docs) / (1 + count)) + 1.0 for tok, count in df.items()}


_IDF = _build_idf()


def _tfidf_vector(text: str) -> dict[str, float]:
    tokens = _tokenize(text)
    if not tokens:
        return {}
    tf = Counter(tokens)
    total = len(tokens)
    vec = {}
    for tok, count in tf.items():
        idf = _IDF.get(tok, 1.5)
        vec[tok] = (count / total) * idf
    return vec


def _cosine_sim(v1: dict[str, float], v2: dict[str, float]) -> float:
    if not v1 or not v2:
        return 0.0
    common = set(v1) & set(v2)
    num = sum(v1[k] * v2[k] for k in common)
    den1 = math.sqrt(sum(val * val for val in v1.values()))
    den2 = math.sqrt(sum(val * val for val in v2.values()))
    if den1 == 0 or den2 == 0:
        return 0.0
    return num / (den1 * den2)


_DEPT_VECTORS: dict[str, dict[str, float]] = {
    dept_id: _tfidf_vector(" ".join(dept.sample_documents) + " " + " ".join(dept.capabilities) + " " + dept.tagline)
    for dept_id, dept in DEPARTMENTS.items()
}


def detect_crisis(text: str) -> CrisisBanner:
    lowered = text.lower()
    for pattern in IMMEDIATE_CRISIS_PATTERNS:
        if re.search(pattern, lowered):
            is_safety = any(w in lowered for w in ("gun", "weapon", "bomb", "shooter", "attacked", "chasing", "assaulted", "raped"))
            return CrisisBanner(
                triggered=True,
                severity="immediate_crisis",
                headline="Immediate Support & Safety Resources Available Right Now",
                guidance=(
                    "You do not have to go through this alone. If you are in immediate physical danger, "
                    "call 911 or Campus Public Safety right away. Confidential 24/7 crisis support is available below."
                    if is_safety
                    else "Your safety and well-being matter most. A 24/7 crisis clinician is being alerted right now, "
                    "and you can connect immediately using the confidential resources below."
                ),
                hotlines=CRISIS_HOTLINES,
            )

    for pattern in URGENT_CARE_PATTERNS:
        if re.search(pattern, lowered):
            return CrisisBanner(
                triggered=True,
                severity="urgent_care",
                headline="Priority Student Care & Support Activated",
                guidance=(
                    "We detected urgent personal distress or safety/housing disruption. Your request has been "
                    "flagged for rapid human outreach, and direct 24/7 support lines are listed below."
                ),
                hotlines=CRISIS_HOTLINES[:3],
            )

    return CrisisBanner(triggered=False, severity="none")


def extract_entities(text: str) -> list[ExtractedEntity]:
    entities: list[ExtractedEntity] = []
    seen: set[tuple[str, str]] = set()

    def add(kind: str, value: str, conf: float = 0.92) -> None:
        key = (kind, value.strip())
        if value.strip() and key not in seen:
            seen.add(key)
            entities.append(ExtractedEntity(kind=kind, value=value.strip(), confidence=conf))

    # Course codes like CS 301, MATH-240, BIO101
    for m in re.finditer(r"\b([A-Z]{2,5}[-\s]?\d{3,4}[A-Z]?)\b", text):
        code = m.group(1)
        if not code.startswith(("1098", "202")):
            add("Course Code", code, 0.94)

    # Dollar amounts
    for m in re.finditer(r"\$\s?\d{1,3}(?:,\d{3})*(?:\.\d{2})?", text):
        add("Amount", m.group(0), 0.96)

    # Deadlines / time sensitivity
    for m in re.finditer(
        r"\b(in\s+\d+\s*(?:min|mins|minutes|hours?|days?)|by\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?|today|tonight|tomorrow|next\s+week|this\s+friday|before\s+finals|before\s+midterms?)\b",
        text,
        re.IGNORECASE,
    ):
        add("Deadline / Timing", m.group(0), 0.90)

    # Known university systems / forms
    system_terms = [
        ("Duo MFA", r"\b(duo|mfa|2fa|two-factor|authenticator)\b"),
        ("Canvas LMS", r"\b(canvas|blackboard|lms)\b"),
        ("Eduroam Wi-Fi", r"\b(eduroam|wi-?fi)\b"),
        ("FAFSA", r"\bfafsa\b"),
        ("F-1 / I-20 / SEVIS", r"\b(f-?1|j-?1|i-?20|ds-?2019|sevis|opt|cpt)\b"),
        ("1098-T Tax Form", r"\b1098-?t\b"),
        ("SSO / NetID", r"\b(sso|netid|outlook)\b"),
    ]
    for label, pat in system_terms:
        if re.search(pat, text, re.IGNORECASE):
            add("System / Document", label, 0.95)

    # Residence halls / buildings
    for m in re.finditer(r"\b((?:West|East|North|South|Oak|Maple|Cedar|Founders)\s+(?:Hall|Dorm|Commons|Tower|Center))\b", text, re.IGNORECASE):
        add("Location", m.group(0), 0.91)

    # Student ID
    for m in re.finditer(r"\b(?:id\s*#?\s*:?\s*)?([ST]?\d{7,9})\b", text, re.IGNORECASE):
        add("Student ID", m.group(1), 0.85)

    return entities[:8]


def score_departments(text: str, context: StudentContext) -> list[DepartmentScore]:
    lowered = text.lower()
    query_vec = _tfidf_vector(text)
    raw_scores: dict[str, float] = {}
    matched_signals_map: dict[str, list[str]] = {}

    for dept_id, dept in DEPARTMENTS.items():
        kw_score = 0.0
        signals: list[str] = []
        for phrase, weight in dept.keywords.items():
            pattern = r"(?<![a-z0-9])" + re.escape(phrase) + r"(?![a-z0-9])"
            if re.search(pattern, lowered):
                kw_score += weight
                signals.append(phrase)

        sem_score = _cosine_sim(query_vec, _DEPT_VECTORS[dept_id]) * 6.5

        # Context prior boosts
        ctx_boost = 0.0
        if context.student_type == "international" and dept_id == "international_office":
            ctx_boost += 0.65
        if context.student_type == "online" and dept_id == "it_helpdesk" and "login" in lowered:
            ctx_boost += 0.35

        total = kw_score + sem_score + ctx_boost
        raw_scores[dept_id] = total
        matched_signals_map[dept_id] = signals[:5]

    # Crisis override amplification
    crisis = detect_crisis(text)
    if crisis.severity == "immediate_crisis":
        is_safety = any(w in lowered for w in ("gun", "weapon", "bomb", "shooter", "attacked", "chasing", "assaulted", "raped", "stalking"))
        target = "campus_safety" if is_safety else "counseling_crisis"
        raw_scores[target] = max(raw_scores[target], 12.0) + 6.0
        if "crisis-protocol" not in matched_signals_map[target]:
            matched_signals_map[target].insert(0, "crisis-protocol")

    # Softmax-like normalization with temperature so confidence feels realistic and discriminative
    max_raw = max(raw_scores.values()) if raw_scores else 0.0
    if max_raw < 0.35:
        # Very vague message: spread mildly
        exp_scores = {k: math.exp(v * 0.45) for k, v in raw_scores.items()}
    else:
        exp_scores = {k: math.exp((v - max_raw) * 0.55) for k, v in raw_scores.items()}

    denom = sum(exp_scores.values()) or 1.0
    results: list[DepartmentScore] = []
    for dept_id, dept in DEPARTMENTS.items():
        prob = exp_scores[dept_id] / denom
        # Calibrate top confidence based on signal strength
        if raw_scores[dept_id] >= 7.0:
            prob = min(0.98, max(prob, 0.84))
        elif raw_scores[dept_id] < 0.5:
            prob = min(prob, 0.25)

        results.append(
            DepartmentScore(
                department_id=dept_id,
                department_name=dept.name,
                queue_code=dept.queue_code,
                score=round(prob, 3),
                matched_signals=matched_signals_map[dept_id],
            )
        )

    results.sort(key=lambda d: d.score, reverse=True)
    return results


def determine_priority(text: str, primary_dept: str, crisis: CrisisBanner) -> PriorityLevel:
    lowered = text.lower()
    if crisis.severity == "immediate_crisis":
        return "P1"
    for pat in P1_DEADLINE_PATTERNS:
        if re.search(pat, lowered):
            return "P1"
    if crisis.severity == "urgent_care":
        return "P2"
    if primary_dept == "housing_dining" and any(w in lowered for w in ("flood", "no heat", "lockout", "locked out", "mold", "eviction")):
        return "P2"
    if primary_dept == "international_office" and any(w in lowered for w in ("expir", "flight", "next week", "tomorrow", "sevis")):
        return "P2"
    for pat in P2_URGENCY_PATTERNS:
        if re.search(pat, lowered):
            return "P2"
    if primary_dept in ("registrar", "academic_advising", "accessibility_services"):
        return "P3"
    return "P3"


def match_playbook(text: str, primary_dept: str, crisis: CrisisBanner) -> SelfServicePlaybook | None:
    if crisis.severity == "immediate_crisis":
        return None
    lowered = text.lower()
    best: tuple[int, Any] = (0, None)
    for pb in PLAYBOOKS:
        hits = sum(1 for phrase in pb.trigger_phrases if phrase in lowered)
        if pb.department_id == primary_dept and hits > best[0]:
            best = (hits, pb)
    if best[0] >= 1 and best[1] is not None:
        pb = best[1]
        return SelfServicePlaybook(
            id=pb.id,
            title=pb.title,
            estimated_minutes=pb.estimated_minutes,
            steps=list(pb.steps),
            action_label=pb.action_label,
            action_url=pb.action_url,
        )
    return None


def build_clarification(
    text: str,
    scores: list[DepartmentScore],
    crisis: CrisisBanner,
    has_prior_clarification: bool,
) -> ClarificationPrompt:
    if crisis.triggered or has_prior_clarification or not scores:
        return ClarificationPrompt(needed=False)

    top = scores[0]
    second = scores[1] if len(scores) > 1 else None
    lowered = text.lower()
    word_count = len(text.split())

    # Ambiguous generic portal/hold/help queries
    if word_count <= 7 and top.score < 0.58:
        if "hold" in lowered:
            return ClarificationPrompt(
                needed=True,
                question="What kind of hold is appearing on your Student Hub?",
                options=[
                    ClarificationOption(id="hold_bursar", label="Tuition / Financial balance hold", department_hint="bursar_billing"),
                    ClarificationOption(id="hold_finaid", label="Pending scholarship or FAFSA hold", department_hint="financial_aid"),
                    ClarificationOption(id="hold_advising", label="Academic advising / registration PIN hold", department_hint="academic_advising"),
                    ClarificationOption(id="hold_isss", label="International SEVIS / I-20 hold", department_hint="international_office"),
                ],
            )
        if any(w in lowered for w in ("portal", "website", "system", "broken", "not working", "error", "issue")):
            return ClarificationPrompt(
                needed=True,
                question="Which campus system or service are you trying to access?",
                options=[
                    ClarificationOption(id="sys_it", label="SSO login, Duo MFA, or Canvas LMS", department_hint="it_helpdesk"),
                    ClarificationOption(id="sys_reg", label="Course registration / add-drop / transcript", department_hint="registrar"),
                    ClarificationOption(id="sys_bursar", label="Tuition bill or payment portal", department_hint="bursar_billing"),
                    ClarificationOption(id="sys_housing", label="Dorm housing / meal plan portal", department_hint="housing_dining"),
                ],
            )
        return ClarificationPrompt(
            needed=True,
            question="To route you to the exact specialist immediately, which area best fits your request?",
            options=[
                ClarificationOption(
                    id=f"opt_{scores[i].department_id}",
                    label=scores[i].department_name,
                    department_hint=scores[i].department_id,
                )
                for i in range(min(3, len(scores)))
            ],
        )

    # Close tie without clear multi-dept phrasing
    if second and top.score < 0.52 and (top.score - second.score) < 0.08:
        return ClarificationPrompt(
            needed=True,
            question=f"Your request touches both {top.department_name} and {second.department_name}. Which is your main priority right now?",
            options=[
                ClarificationOption(id=f"pick_{top.department_id}", label=f"Primary: {top.department_name}", department_hint=top.department_id),
                ClarificationOption(id=f"pick_{second.department_id}", label=f"Primary: {second.department_name}", department_hint=second.department_id),
                ClarificationOption(id="pick_both", label="Both teams need to coordinate together", department_hint=top.department_id),
            ],
        )

    return ClarificationPrompt(needed=False)


def ticket_prio_label(priority: PriorityLevel) -> str:
    return {
        "P1": "P1 Critical",
        "P2": "P2 Urgent",
        "P3": "P3 Standard",
        "P4": "P4 Routine",
    }.get(priority, priority)


def run_local_hybrid_triage(
    text: str,
    context: StudentContext,
    has_prior_clarification: bool = False,
) -> dict[str, Any]:
    """Produce a complete structured triage payload using the local Hybrid NLP engine."""
    crisis = detect_crisis(text)
    entities = extract_entities(text)
    scores = score_departments(text, context)

    primary = scores[0]
    # Secondary co-routing if another department has strong signal (>=0.20 and matched keywords)
    secondary_ids: list[str] = []
    for candidate in scores[1:4]:
        if candidate.score >= 0.20 and len(candidate.matched_signals) >= 1:
            secondary_ids.append(candidate.department_id)
        if len(secondary_ids) >= 2:
            break

    priority = determine_priority(text, primary.department_id, crisis)
    sla_minutes = PRIORITY_SLA_MINUTES[priority]
    playbook = match_playbook(text, primary.department_id, crisis)
    clarification = build_clarification(text, scores, crisis, has_prior_clarification)

    dept_def = DEPARTMENTS[primary.department_id]
    secondary_names = [DEPARTMENTS[d].name for d in secondary_ids]

    entity_summary = ", ".join(f"{e.kind}: {e.value}" for e in entities[:4]) or "None extracted"
    signals_txt = ", ".join(primary.matched_signals) if primary.matched_signals else "semantic similarity"

    def _fmt_time(mins: int) -> str:
        if mins >= 60 and mins % 60 == 0:
            hrs = mins // 60
            return f"{hrs} hour" if hrs == 1 else f"{hrs} hours"
        return f"{mins} mins"

    sla_text = _fmt_time(sla_minutes)

    if crisis.severity == "immediate_crisis":
        summary = f"URGENT SAFETY/CRISIS TRIAGE: Immediate outreach via {dept_def.name}"
        student_response = (
            f"I want to make sure you get safe, immediate support right now. I have prioritized your request as "
            f"{priority} (target response: {sla_text}) with {dept_def.name} ({dept_def.phone}). "
            f"Please also use the 24/7 confidential hotlines shown above if you want to speak with someone immediately."
        )
    elif clarification.needed:
        summary = f"Provisional triage to {dept_def.name} (awaiting 1-click clarification)"
        student_response = (
            f"I have tentatively matched your request to {dept_def.name} ({int(primary.score * 100)}% confidence). "
            f"Answer the quick question below so I can lock in the exact team and speed up your resolution."
        )
    else:
        co_route_note = f" (also shared with {', '.join(secondary_names)})" if secondary_names else ""
        pb_note = f" While an agent picks this up, you can try the {playbook.estimated_minutes}-minute self-service steps below." if playbook else ""
        summary = f"{dept_def.name}: " + (text.strip()[:95] + ("..." if len(text.strip()) > 95 else ""))
        student_response = (
            f"Got it—I've routed your request directly to {dept_def.name} ({dept_def.queue_code}){co_route_note} "
            f"at priority {priority} (target response: {sla_text}).{pb_note}"
        )

    handoff_brief = [
        f"Primary Intent & Queue: {dept_def.name} ({dept_def.queue_code}) | Confidence: {int(primary.score * 100)}% | Signals: {signals_txt}",
        f"Student Profile: {context.student_type.title()} student ({context.campus_location or 'Main Campus'}) via {context.channel.replace('_', ' ')}",
        f"Extracted Entities: {entity_summary}",
    ]
    if secondary_names:
        handoff_brief.append(f"Cross-Department Coordination Needed: {', '.join(secondary_names)}")

    rationale = (
        f"Classified to {dept_def.name} using weighted campus ontology ({signals_txt}) "
        f"and TF-IDF semantic similarity. Priority set to {priority} ({sla_minutes}m SLA)."
    )

    urgency_label = {
        "P1": "Immediate",
        "P2": "Within 48 Hours",
        "P3": "This Week",
        "P4": "Routine",
    }[priority]

    dept_category_map = {
        "counseling_crisis": "Personal / Well-being",
        "campus_safety": "Safety & Title IX",
        "it_helpdesk": "Technical / ERP & IT",
        "financial_aid": "Financial Aid & Scholarships",
        "bursar_billing": "Finance Department & Fees",
        "registrar": "Registrar & Exam Cell",
        "academic_advising": "HOD & Academic Advising",
        "housing_dining": "Hostel, Housing & Mess",
        "transport_office": "Transport & Shuttle",
        "placement_cell": "Training & Placement Cell",
        "international_office": "Immigration / Visa",
        "accessibility_services": "Accessibility Cell",
    }

    dept_docs_map = {
        "counseling_crisis": ["Student ID", "Preferred callback phone number"],
        "campus_safety": ["Incident time/location details", "Screenshots or witness info if safe to share"],
        "it_helpdesk": ["NetID / University Email", "Screenshot of error or Duo prompt", "Course code if exam-related"],
        "financial_aid": ["Student ID", "FAFSA / Scholarship Award Letter", "Screenshot of Student Hub aid status"],
        "bursar_billing": ["Student ID", "Fee payment receipt / challan / bank UTR", "Screenshot of Finance balance or hold"],
        "registrar": ["Student ID", "Course code & exam roll/CRN number", "Hall ticket or marksheet screenshot"],
        "academic_advising": ["Student ID", "Attendance log / medical note / course syllabus", "Project or subject details for HOD review"],
        "housing_dining": ["Student ID & Hostel/Room number", "Photo of maintenance issue", "Mess / campus ID card number"],
        "transport_office": ["Student ID", "Bus route number & boarding stop", "Old bus pass or vehicle RC (if parking)"],
        "placement_cell": ["Student ID & Updated Resume PDF", "Company offer letter / email", "Latest CGPA / marksheet summary"],
        "international_office": ["Passport & F-1/J-1 Visa page", "Current I-20 / DS-2019", "Travel itinerary or job offer letter"],
        "accessibility_services": ["Student ID", "Provider/medical documentation (if available)", "Upcoming exam dates & course codes"],
    }

    involved_ids = [primary.department_id, *secondary_ids]
    issue_breakdown: list[dict[str, str]] = []
    for idx_d, did in enumerate(involved_ids):
        d_obj = DEPARTMENTS[did]
        issue_breakdown.append(
            {
                "category": dept_category_map.get(did, "Support"),
                "issue": text.strip()[:110] if idx_d == 0 else f"Co-related {dept_category_map.get(did, 'support')} need",
                "urgency": urgency_label if idx_d == 0 else ("Within 48 Hours" if priority in ("P1", "P2") else "This Week"),
                "department_id": did,
                "department_name": d_obj.name,
                "who_to_contact": d_obj.primary_contact_role,
                "what_they_can_do": d_obj.capabilities[0] + (f"; {d_obj.capabilities[1]}" if len(d_obj.capabilities) > 1 else ""),
            }
        )

    documents_to_gather = dept_docs_map.get(primary.department_id, ["University Student ID", "Relevant screenshots"])

    dept_step_tailored = {
        "academic_advising": [
            "Check your current grades against the course syllabus before any drop or exam deadlines.",
            "Book an advising meeting this week and ask about free peer tutoring for the course.",
            "If work hours or tuition stress are affecting your classes, ask your advisor to connect you with Financial Aid for grants or work-study.",
        ],
        "financial_aid": [
            "Open Student Hub → Financial Aid → To-Do List and check if any FAFSA form or signature is missing.",
            "Ask Financial Aid to place a temporary hold extension or check if you qualify for an emergency student grant while your aid is processed.",
            "Confirm with the Bursar / Finance office that your classes will not be dropped while your aid is under review.",
        ],
        "bursar_billing": [
            "Open Student Hub → Bursar Billing and download your itemized fee statement to review the exact balance.",
            "Set up a tuition payment plan or ask for a short hold extension before the late-fee or drop deadline.",
            "Save your payment receipt or pending-aid reference number in case you need to show proof for course registration.",
        ],
        "it_helpdesk": [
            "Take a clear screenshot of the error message, Duo MFA prompt, or Canvas page.",
            "Try the quick self-service recovery steps first; if you are locked out right before an exam, call (555) 019-4357 immediately.",
            "Share your ticket number with your instructor if an online quiz or exam deadline is affected.",
        ],
        "housing_dining": [
            "Take clear photos or a short video of the leak, mold, heating, or lock issue right away.",
            "Share your building and room number so Facilities can send a technician or arrange temporary housing if needed.",
            "If the room is unsafe or unlivable tonight, call the On-Call Residence Director at (555) 019-4663.",
        ],
        "international_office": [
            "Check your SEVIS record, passport expiry date, and I-20 / DS-2019 dates in the ISSS Global Portal.",
            "Upload your flight itinerary or job offer letter so your DSO can prioritize urgent travel signatures or CPT/OPT approval.",
            "Do not drop below full-time credits or travel outside the country without written confirmation from your DSO.",
        ],
        "counseling_crisis": [
            "If you feel unsafe or in immediate distress, call or text 988 or the Campus Crisis Line at (555) 019-2470 (Press 1) right now.",
            "Visit the Student Wellness Pavilion (Suite 200) for a same-day walk-in or virtual check-in with a counselor.",
            "If this is affecting your classes or exams, ask your counselor to help coordinate temporary academic flexibility.",
        ],
        "campus_safety": [
            "Move to a safe, well-lit public space or stay with a trusted friend or Resident Assistant right now.",
            "Call Campus Public Safety at (555) 019-9111 (or 911 for emergencies) if there is any immediate danger.",
            "Save any messages, screenshots, or details, and ask for a confidential Safety or Title IX Advocate.",
        ],
        "transport_office": [
            "Check your bus route number, boarding stop, and semester transport fee status in Student Hub.",
            "Use the Transport Portal link above to generate a temporary QR bus pass if you need one right away.",
            "Call the Transport Office at (555) 019-8726 to report missed pickups, delays, or parking permit issues.",
        ],
        "placement_cell": [
            "Make sure your latest resume PDF and current CGPA are updated on the Training & Placement Portal.",
            "Keep your company offer email or internship details ready to request an official NOC letter.",
            "Reach out to your department Placement Coordinator if you need help with drive eligibility or an exam clash.",
        ],
    }

    extra_steps = dept_step_tailored.get(
        primary.department_id,
        [
            f"Open Student Hub to check for any active holds or pending tasks linked to {dept_def.name}.",
            f"Use the ready-to-send email below to share your screenshots or details with {dept_def.contact_email}.",
            f"Confirm they received your message and follow up if you don't hear back within {sla_text}.",
        ],
    )

    action_plan = [
        f"Save your ticket number ({priority}, expected reply within {sla_text}) routed to {dept_def.name}.",
        f"Keep these details handy before reaching out: {', '.join(documents_to_gather)}.",
        *(
            [f"Try the {playbook.estimated_minutes}-minute self-service fix ({playbook.title}) first to see if it solves your issue right away."]
            if playbook
            else []
        ),
        *extra_steps,
        (
            f"Also follow up with {', '.join(secondary_names)} using the same details so both offices stay coordinated."
            if secondary_names
            else f"Send the ready-to-use email below to {dept_def.contact_email} if you need to attach files or follow up directly."
        ),
        f"If you don't receive a reply within {sla_text}, escalate to {dept_def.escalation_team} at {dept_def.phone}.",
    ]
    student_name = context.student_name or "[My Name]"
    student_id = context.student_id or "[My Student ID]"
    outreach_template = {
        "to_office": dept_def.name,
        "contact_role": dept_def.primary_contact_role,
        "to_email": dept_def.contact_email,
        "subject": f"[{priority} Support Request] {dept_def.name} — {student_name} ({student_id})",
        "body": (
            f"Hello {dept_def.name} Team,\n\n"
            f"My name is {student_name} (Student ID: {student_id}, {context.student_type.title()}).\n"
            f"I am reaching out regarding the following situation:\n"
            f"\"{text.strip()}\"\n\n"
            f"Please let me know what next steps or documents you need from me. Thank you for your help.\n\n"
            f"Best regards,\n{student_name}\n{student_id}"
        ),
    }

    privacy_badge = (
        "Confidential Restricted Scope • Counseling / Title IX Privacy"
        if primary.department_id in ("counseling_crisis", "campus_safety")
        else "FERPA Protected • Standard Support Scope"
    )

    return {
        "crisis": crisis,
        "entities": entities,
        "scores": scores,
        "primary_department_id": primary.department_id,
        "secondary_department_ids": secondary_ids,
        "priority": priority,
        "sla_minutes": sla_minutes,
        "playbook": playbook,
        "clarification": clarification,
        "summary": summary,
        "student_response": student_response,
        "agent_handoff_brief": handoff_brief,
        "routing_rationale": rationale,
        "confidence": primary.score,
        "issue_breakdown": issue_breakdown,
        "action_plan": action_plan,
        "documents_to_gather": documents_to_gather,
        "outreach_template": outreach_template,
        "privacy_badge": privacy_badge,
    }

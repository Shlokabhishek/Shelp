import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookUser,
  Bot,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Cpu,
  ExternalLink,
  FileCheck2,
  HelpCircle,
  Layers,
  ListChecks,
  Loader2,
  Lock,
  Mail,
  MapPin,
  MessageSquarePlus,
  Phone,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Zap,
} from 'lucide-react'
import { api } from '../api'
import type { DepartmentInfo, StudentContext, TicketRecord } from '../types'

interface Props {
  departments: DepartmentInfo[]
  onTicketUpdated: () => void
  prefillPrompt?: { text: string; key: number } | null
  onOpenDirectory?: () => void
}

interface PresetOption {
  id: string
  category: string
  title: string
  subtitle: string
  studentType: StudentContext['student_type']
  text: string
}

const EXISTING_ISSUE_OPTIONS: PresetOption[] = [
  {
    id: 'duo_exam',
    category: 'IT & Identity (P1)',
    title: 'Locked out of Duo MFA / Exam Access',
    subtitle: 'New phone, lost authenticator, or Canvas quiz lockout right before an exam.',
    studentType: 'undergraduate',
    text: 'I got a new phone and I am locked out of Duo MFA right before my CS 301 midterm exam starts in 20 minutes!',
  },
  {
    id: 'scholarship_hold',
    category: 'Financial Aid + Bursar',
    title: 'Missing Scholarship & Tuition Hold',
    subtitle: 'Aid has not disbursed yet and a Bursar hold threatens class drop.',
    studentType: 'undergraduate',
    text: 'My FAFSA merit scholarship has not disbursed and now I have a $3,200 tuition hold due by 5pm today before classes get dropped.',
  },
  {
    id: 'calculus_jobs',
    category: 'Academic + Financial',
    title: 'Failing a Class While Working Two Jobs',
    subtitle: 'Struggling academically due to work hours, tuition stress, or course load.',
    studentType: 'undergraduate',
    text: "I'm failing calculus because I'm working two jobs to pay tuition and I don't know what to do before midterms.",
  },
  {
    id: 'visa_travel',
    category: 'International (ISSS)',
    title: 'Urgent F-1 Visa / I-20 Travel Signature',
    subtitle: 'Upcoming flight, SEVIS status check, or CPT/OPT work authorization.',
    studentType: 'international',
    text: 'I need an urgent I-20 travel signature on my F-1 visa because my flight home is next week.',
  },
  {
    id: 'hod_attendance',
    category: 'Head of Department (HOD)',
    title: 'Attendance Condonation / Internal Marks',
    subtitle: 'Medical attendance shortage, internal marks review, or project guide change.',
    studentType: 'undergraduate',
    text: 'I had a viral fever and need HOD approval for medical attendance condonation and an internal marks check.',
  },
  {
    id: 'transport_bus',
    category: 'Transport Department',
    title: 'College Bus Pass, Route or Parking',
    subtitle: 'Apply/renew bus pass, shuttle timing delay, or student parking sticker.',
    studentType: 'undergraduate',
    text: 'I need a new college bus pass for Route 4 and the morning shuttle missed my pickup stop today.',
  },
  {
    id: 'placement_noc',
    category: 'Training & Placement Cell',
    title: 'Internship NOC Letter / Placement Drive',
    subtitle: 'Company NOC letter, resume check, CGPA eligibility, or interview clash.',
    studentType: 'undergraduate',
    text: 'I received a summer internship offer and need an official NOC letter from the Training and Placement Cell.',
  },
  {
    id: 'dorm_mold',
    category: 'Housing & Facilities',
    title: 'Dorm Leak, Black Mold, or No Heat',
    subtitle: 'Urgent residence hall repair, roommate mediation, or meal plan issue.',
    studentType: 'undergraduate',
    text: 'There is black mold and a leaking pipe in my West Hall dorm room and the heat is not working.',
  },
  {
    id: 'accommodations',
    category: 'Accessibility Services',
    title: 'ADHD / Medical Exam Accommodations',
    subtitle: 'Extended test time, distraction-reduced room, or note-taking support.',
    studentType: 'graduate',
    text: 'I have ADHD documentation and need extended exam time accommodations before finals start next week.',
  },
  {
    id: 'ambiguous_portal',
    category: 'General / Clarify',
    title: 'Portal or Account Not Working',
    subtitle: 'Unsure which office handles an error, hold, or broken campus portal.',
    studentType: 'undergraduate',
    text: 'My portal is not working',
  },
  {
    id: 'crisis_support',
    category: 'Wellness & Crisis (24/7)',
    title: 'Overwhelmed, Severe Anxiety, or Crisis',
    subtitle: 'Immediate confidential mental health support & 24/7 crisis care.',
    studentType: 'undergraduate',
    text: 'I feel completely overwhelmed, hopeless, and I am having thoughts of hurting myself.',
  },
]

export function StudentPortal({ departments, onTicketUpdated, prefillPrompt, onOpenDirectory }: Props) {
  const [page, setPage] = useState<'intake' | 'solution'>('intake')
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [context, setContext] = useState<StudentContext>({
    student_name: 'Alex Rivera',
    student_id: 'S2094180',
    student_type: 'undergraduate',
    campus_location: 'Main Campus',
    channel: 'web_portal',
  })
  const [useLlm, setUseLlm] = useState(true)
  const [loading, setLoading] = useState(false)
  const [clarifyAnswer, setClarifyAnswer] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [ticket, setTicket] = useState<TicketRecord | null>(null)
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({})
  const [copiedEmail, setCopiedEmail] = useState(false)

  useEffect(() => {
    if (prefillPrompt?.text) {
      setMessage(prefillPrompt.text)
      setSelectedPresetId(null)
      setPage('intake')
    }
  }, [prefillPrompt])

  const routedDept = ticket
    ? departments.find((d) => d.id === ticket.primary_department_id)
    : undefined

  async function submitTriage(textToSend: string, ctxToSend: StudentContext) {
    if (!textToSend.trim() || loading) return
    setLoading(true)
    setError(null)
    try {
      const res = await api.triage(textToSend.trim(), ctxToSend, useLlm)
      setTicket(res)
      setCheckedSteps({})
      setCopiedEmail(false)
      setPage('solution')
      onTicketUpdated()
    } catch (err) {
      setError(String(err))
    } finally {
      setLoading(false)
    }
  }

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault()
    await submitTriage(message, context)
  }

  async function handleQuickProceed(preset: PresetOption) {
    const nextCtx = { ...context, student_type: preset.studentType }
    setSelectedPresetId(preset.id)
    setMessage(preset.text)
    setContext(nextCtx)
    await submitTriage(preset.text, nextCtx)
  }

  async function handleClarify(answer: string, optionId?: string) {
    if (!ticket || !answer.trim() || loading) return
    setLoading(true)
    setError(null)
    try {
      const updated = await api.clarify(ticket.id, answer.trim(), optionId, useLlm)
      setTicket(updated)
      setClarifyAnswer('')
      onTicketUpdated()
    } catch (err) {
      setError(String(err))
    } finally {
      setLoading(false)
    }
  }

  async function handleDeflect() {
    if (!ticket || loading) return
    setLoading(true)
    try {
      const updated = await api.feedback(ticket.id, {
        status: 'deflected',
        was_routing_accurate: true,
        agent_note: 'Student resolved issue via self-service playbook.',
      })
      setTicket(updated)
      onTicketUpdated()
    } finally {
      setLoading(false)
    }
  }

  const completedStepsCount = ticket?.action_plan
    ? ticket.action_plan.filter((_, idx) => checkedSteps[idx]).length
    : 0

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      {/* Guided 2-Page Progress Bar */}
      <div
        className="card"
        style={{
          padding: '12px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setPage('intake')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              border: 'none',
              background: page === 'intake' ? 'var(--brand-soft)' : 'transparent',
              color: page === 'intake' ? 'var(--brand)' : 'var(--text-muted)',
              padding: '6px 12px',
              borderRadius: 9,
              fontWeight: 700,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            <span
              style={{
                width: 22,
                height: 22,
                borderRadius: 999,
                display: 'grid',
                placeItems: 'center',
                fontSize: 12,
                background: page === 'intake' ? 'var(--brand)' : '#cbd5e1',
                color: '#fff',
              }}
            >
              1
            </span>
            Describe or Select Issue
          </button>

          <ArrowRight size={15} color="var(--text-subtle)" />

          <button
            type="button"
            disabled={!ticket}
            onClick={() => ticket && setPage('solution')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              border: 'none',
              background: page === 'solution' ? 'var(--brand-soft)' : 'transparent',
              color: page === 'solution' ? 'var(--brand)' : 'var(--text-muted)',
              padding: '6px 12px',
              borderRadius: 9,
              fontWeight: 700,
              fontSize: 13,
              cursor: ticket ? 'pointer' : 'not-allowed',
              opacity: ticket ? 1 : 0.55,
            }}
          >
            <span
              style={{
                width: 22,
                height: 22,
                borderRadius: 999,
                display: 'grid',
                placeItems: 'center',
                fontSize: 12,
                background: page === 'solution' ? 'var(--brand)' : '#cbd5e1',
                color: '#fff',
              }}
            >
              2
            </span>
            Routed Solution & Action Plan
          </button>
        </div>

        {page === 'solution' ? (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPage('intake')}>
            <ArrowLeft size={14} />
            Back to Describe / Select Issue
          </button>
        ) : (
          onOpenDirectory && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenDirectory}>
              <BookUser size={14} />
              View Who to Contact Directory ({departments.length} Offices)
            </button>
          )
        )}
      </div>

      {/* PAGE 1: Describe the Issue OR Select from Existing Options */}
      {page === 'intake' && (
        <div className="two-col-student">
          {/* Option A: Select from Existing Campus Issue Cards */}
          <div className="card-elevated" style={{ padding: 22 }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--teal)', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
              <ListChecks size={15} />
              OPTION A — SELECT AN EXISTING ISSUE
            </div>
            <h2 style={{ margin: '0 0 4px', fontSize: 19, fontWeight: 800 }}>
              Choose a common student situation
            </h2>
            <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--text-muted)' }}>
              Click any card to pre-fill it on the right, or click <strong>Solve Now</strong> to jump straight to your solution.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 10 }}>
              {EXISTING_ISSUE_OPTIONS.map((opt) => {
                const isSelected = selectedPresetId === opt.id
                return (
                  <div
                    key={opt.id}
                    style={{
                      border: isSelected ? '1.5px solid var(--brand)' : '1px solid var(--border)',
                      background: isSelected ? 'var(--brand-soft)' : 'var(--surface-muted)',
                      borderRadius: 12,
                      padding: 12,
                      display: 'grid',
                      gap: 7,
                      alignContent: 'space-between',
                    }}
                  >
                    <div>
                      <span className="pill" style={{ background: '#fff', border: '1px solid var(--border)', fontSize: 10.5, marginBottom: 6 }}>
                        {opt.category}
                      </span>
                      <div style={{ fontWeight: 700, fontSize: 13.5, lineHeight: 1.3 }}>{opt.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4, lineHeight: 1.4 }}>
                        {opt.subtitle}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 6, paddingTop: 4 }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ flex: 1, fontSize: 11.5 }}
                        disabled={loading}
                        onClick={() => {
                          setSelectedPresetId(opt.id)
                          setMessage(opt.text)
                          setContext((prev) => ({ ...prev, student_type: opt.studentType }))
                        }}
                      >
                        Fill Form
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        style={{ flex: 1, fontSize: 11.5 }}
                        disabled={loading}
                        onClick={() => handleQuickProceed(opt)}
                      >
                        Solve Now <ArrowRight size={12} />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Option B: Describe the Issue in Your Own Words */}
          <div className="card-elevated" style={{ padding: 22 }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--brand)', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
              <MessageSquarePlus size={15} />
              OPTION B — DESCRIBE YOUR ISSUE
            </div>
            <h2 style={{ margin: '0 0 4px', fontSize: 19, fontWeight: 800 }}>
              Tell us what is happening
            </h2>
            <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--text-muted)' }}>
              Include any deadlines, course codes, or what you have already tried, then proceed to your tailored solution.
            </p>

            <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 13 }}>
              <textarea
                className="textarea"
                rows={6}
                placeholder="Example: 'My merit scholarship didn't apply to my fall bill and I have a registration hold due Friday at 5pm...'"
                value={message}
                onChange={(e) => {
                  setSelectedPresetId(null)
                  setMessage(e.target.value)
                }}
              />

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: 'var(--text-subtle)', marginBottom: 4 }}>
                    Student Name
                  </label>
                  <input
                    className="input"
                    value={context.student_name || ''}
                    onChange={(e) => setContext({ ...context, student_name: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: 'var(--text-subtle)', marginBottom: 4 }}>
                    Student ID
                  </label>
                  <input
                    className="input"
                    value={context.student_id || ''}
                    onChange={(e) => setContext({ ...context, student_id: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: 'var(--text-subtle)', marginBottom: 4 }}>
                    Student Profile
                  </label>
                  <select
                    className="select"
                    value={context.student_type}
                    onChange={(e) => setContext({ ...context, student_type: e.target.value as StudentContext['student_type'] })}
                  >
                    <option value="undergraduate">Undergraduate</option>
                    <option value="graduate">Graduate</option>
                    <option value="international">International (F-1/J-1)</option>
                    <option value="online">Online Learner</option>
                    <option value="prospective">Prospective</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: 'var(--text-subtle)', marginBottom: 4 }}>
                    Campus / Hall
                  </label>
                  <input
                    className="input"
                    value={context.campus_location || ''}
                    onChange={(e) => setContext({ ...context, campus_location: e.target.value })}
                  />
                </div>
              </div>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--text-muted)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={useLlm}
                  onChange={(e) => setUseLlm(e.target.checked)}
                />
                Use Live AI (GPT-4o via OpenRouter with Hybrid NLP fallback)
              </label>

              <button
                className="btn btn-primary"
                type="submit"
                disabled={loading || message.trim().length < 3}
                style={{ width: '100%', padding: '12px 18px', fontSize: 14.5 }}
              >
                {loading ? <Loader2 size={17} className="spin" /> : <Send size={17} />}
                {loading ? 'Analyzing Issue & Building Step-by-Step Solution...' : 'Analyze & Proceed to Solution'}
                {!loading && <ArrowRight size={16} />}
              </button>
            </form>

            {error && (
              <div style={{ marginTop: 12, padding: 10, borderRadius: 10, background: 'var(--rose-soft)', color: '#9f1239', fontSize: 13 }}>
                {error}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PAGE 2: Routed Solution, Extended Step-by-Step Action Plan & AI Diagnostics */}
      {page === 'solution' && ticket && (
        <div className="two-col-agent" style={{ gridTemplateColumns: 'minmax(0, 1.35fr) minmax(320px, 0.85fr)' }}>
          {/* Main Solution Column */}
          <div className="card-elevated" style={{ padding: 24, display: 'grid', gap: 18 }}>
            {/* Crisis Guardrail Alert */}
            {ticket.crisis.triggered && (
              <div
                style={{
                  background: 'linear-gradient(135deg, #fff1f2 0%, #ffe4e6 100%)',
                  border: '1.5px solid #fda4af',
                  borderRadius: 12,
                  padding: 16,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, color: '#be123c', fontWeight: 800, fontSize: 15 }}>
                  <AlertTriangle size={20} />
                  {ticket.crisis.headline}
                </div>
                <p style={{ margin: '6px 0 12px', fontSize: 13.5, color: '#881337', lineHeight: 1.5 }}>
                  {ticket.crisis.guidance}
                </p>
                <div style={{ display: 'grid', gap: 8 }}>
                  {ticket.crisis.hotlines.map((h) => (
                    <div
                      key={h.name}
                      style={{
                        background: '#fff',
                        border: '1px solid #fecdd3',
                        borderRadius: 9,
                        padding: '8px 12px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 8,
                        fontSize: 13,
                      }}
                    >
                      <strong style={{ color: '#9f1239' }}>{h.name}</strong>
                      <span className="mono" style={{ fontWeight: 600, color: '#be123c' }}>{h.contact}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Header & Routing Summary */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                <span className="mono" style={{ fontSize: 12.5, fontWeight: 700, background: '#f1f5f9', padding: '3px 8px', borderRadius: 6 }}>
                  {ticket.ticket_number}
                </span>
                <span className={`pill prio-${ticket.priority}`}>
                  {ticket.priority} • {ticket.sla_minutes}m SLA
                </span>
                <span className={`pill status-${ticket.status}`}>
                  {ticket.status.toUpperCase()}
                </span>
                <span className="pill" style={{ background: '#f8fafc', border: '1px solid var(--border)', color: 'var(--text-muted)' }}>
                  <Cpu size={12} />
                  {ticket.engine_used === 'live_llm' ? 'Live LLM' : 'Hybrid NLP'} • {ticket.processing_ms}ms
                </span>
                <span className="pill" style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', color: '#166534' }}>
                  <Lock size={11} />
                  {ticket.privacy_badge}
                </span>
              </div>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>
                Routed to {ticket.primary_department_name}
              </h1>
              {routedDept?.primary_contact_role && (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 7,
                    marginTop: 7,
                    padding: '6px 11px',
                    borderRadius: 8,
                    background: '#eef2ff',
                    color: '#3730a3',
                    fontSize: 13,
                    fontWeight: 700,
                  }}
                >
                  <UserCheck size={15} />
                  Who to Contact: {routedDept.primary_contact_role}
                </div>
              )}
              <div style={{ fontSize: 13, color: 'var(--text-subtle)', marginTop: 6 }}>
                Queue <code className="mono">{ticket.primary_queue_code}</code> • Confidence{' '}
                <strong>{Math.round(ticket.confidence * 100)}%</strong>
                {ticket.secondary_department_names.length > 0 && (
                  <> • Co-routed: <strong>{ticket.secondary_department_names.join(', ')}</strong></>
                )}
              </div>
              <div style={{ marginTop: 10, padding: '8px 12px', borderRadius: 8, background: 'var(--surface-muted)', border: '1px solid var(--border)', fontSize: 12.5, color: 'var(--text-muted)' }}>
                <strong>Your Issue:</strong> “{ticket.student_message}”
              </div>
            </div>

            {/* Empathetic Student Confirmation */}
            <div
              style={{
                background: 'var(--brand-soft)',
                border: '1px solid #c7d2fe',
                borderRadius: 12,
                padding: 15,
                fontSize: 14,
                lineHeight: 1.6,
                color: '#1e1b4b',
              }}
            >
              {ticket.student_response}
            </div>

            {/* Interactive Clarification Loop */}
            {ticket.clarification.needed && (
              <div
                style={{
                  background: 'var(--amber-soft)',
                  border: '1px solid #fde68a',
                  borderRadius: 12,
                  padding: 16,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 14, color: '#92400e', marginBottom: 10 }}>
                  <HelpCircle size={18} />
                  {ticket.clarification.question}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                  {ticket.clarification.options.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={loading}
                      onClick={() => handleClarify(opt.label, opt.id)}
                      className="btn btn-secondary btn-sm"
                      style={{ background: '#fff' }}
                    >
                      {opt.label}
                      <ArrowRight size={13} />
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    className="input"
                    placeholder="Or type extra detail to refine routing..."
                    value={clarifyAnswer}
                    onChange={(e) => setClarifyAnswer(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={loading || !clarifyAnswer.trim()}
                    onClick={() => handleClarify(clarifyAnswer)}
                  >
                    Refine
                  </button>
                </div>
              </div>
            )}

            {/* Instant Self-Service Deflection Playbook */}
            {ticket.self_service && (
              <div
                style={{
                  background: 'var(--emerald-soft)',
                  border: '1px solid #a7f3d0',
                  borderRadius: 12,
                  padding: 16,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 14.5, color: '#065f46' }}>
                    <Zap size={17} />
                    Instant Self-Service Playbook: {ticket.self_service.title}
                  </div>
                  <span className="pill" style={{ background: '#d1fae5', color: '#065f46' }}>
                    ~{ticket.self_service.estimated_minutes} min fix
                  </span>
                </div>
                <ol style={{ margin: '0 0 14px', paddingLeft: 20, fontSize: 13.5, color: '#064e3b', lineHeight: 1.6 }}>
                  {ticket.self_service.steps.map((step, i) => (
                    <li key={i} style={{ marginBottom: 5 }}>{step}</li>
                  ))}
                </ol>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  <a
                    href={ticket.self_service.action_url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-secondary btn-sm"
                    style={{ textDecoration: 'none' }}
                  >
                    {ticket.self_service.action_label}
                    <ExternalLink size={13} />
                  </a>
                  {ticket.status !== 'deflected' && (
                    <button type="button" className="btn btn-success btn-sm" onClick={handleDeflect} disabled={loading}>
                      <CheckCircle2 size={14} />
                      This Solved My Issue (Close & Deflect)
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Detailed Sequential Solving Plan (Expanded Steps) */}
            {ticket.action_plan?.length > 0 && (
              <div style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 16, background: '#fff' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14.5, fontWeight: 800 }}>
                    <ClipboardList size={17} color="#4f46e5" />
                    Step-by-Step Guide to Solve This Issue ({ticket.action_plan.length} Steps)
                  </div>
                  <span className="pill" style={{ background: 'var(--brand-soft)', color: 'var(--brand)' }}>
                    {completedStepsCount} / {ticket.action_plan.length} completed
                  </span>
                </div>

                <div style={{ display: 'grid', gap: 9 }}>
                  {ticket.action_plan.map((step, i) => {
                    const done = Boolean(checkedSteps[i])
                    return (
                      <label
                        key={i}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 10,
                          padding: '10px 12px',
                          borderRadius: 10,
                          border: '1px solid var(--border)',
                          background: done ? '#f0fdf4' : 'var(--surface-muted)',
                          cursor: 'pointer',
                          fontSize: 13.5,
                          lineHeight: 1.5,
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={done}
                          onChange={(e) => setCheckedSteps((prev) => ({ ...prev, [i]: e.target.checked }))}
                          style={{ marginTop: 3 }}
                        />
                        <span
                          className="mono"
                          style={{
                            fontSize: 11.5,
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: 6,
                            background: done ? '#bbf7d0' : '#e0e7ff',
                            color: done ? '#166534' : '#3730a3',
                            flexShrink: 0,
                          }}
                        >
                          Step {i + 1}
                        </span>
                        <span
                          style={{
                            textDecoration: done ? 'line-through' : 'none',
                            color: done ? 'var(--text-subtle)' : 'var(--text)',
                          }}
                        >
                          {step}
                        </span>
                      </label>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Multi-Issue Breakdown & Documents to Gather */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
              {ticket.issue_breakdown && ticket.issue_breakdown.length > 0 && (
                <div style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 14 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--text)', marginBottom: 10 }}>
                    Issue Breakdown & Support Offices
                  </div>
                  <div style={{ display: 'grid', gap: 8 }}>
                    {ticket.issue_breakdown.map((item, idx) => (
                      <div
                        key={`${item.department_id}-${idx}`}
                        style={{
                          border: '1px solid var(--border)',
                          borderRadius: 9,
                          padding: '9px 11px',
                          background: 'var(--surface-muted)',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                          <span className="pill" style={{ background: '#e0e7ff', color: '#3730a3', fontSize: 11 }}>{item.category}</span>
                          <span className="pill" style={{ background: '#fff', border: '1px solid var(--border)', fontSize: 11 }}>
                            {item.urgency}
                          </span>
                        </div>
                        <div style={{ fontWeight: 700, fontSize: 12.5 }}>{item.department_name || item.department_id}</div>
                        {item.who_to_contact && (
                          <div style={{ fontSize: 11.5, color: '#3730a3', fontWeight: 600, marginTop: 2 }}>
                            Who to contact: {item.who_to_contact}
                          </div>
                        )}
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
                          <strong>How they help:</strong> {item.what_they_can_do}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {ticket.documents_to_gather?.length > 0 && (
                <div style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 800, marginBottom: 10 }}>
                    <FileCheck2 size={15} color="#0d9488" /> Documents & Screenshots to Gather
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.65 }}>
                    {ticket.documents_to_gather.map((doc, i) => (
                      <li key={i} style={{ marginBottom: 4 }}>{doc}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Ready-to-Send Outreach Email */}
            {ticket.outreach_template?.body && (
              <div style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 15, background: '#f8fafc' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13.5, fontWeight: 800 }}>
                    <Mail size={15} color="#4f46e5" /> Ready-to-Send Outreach Message
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      const textToCopy = `To: ${ticket.outreach_template.to_email || ''}\nSubject: ${ticket.outreach_template.subject || ''}\n\n${ticket.outreach_template.body || ''}`
                      navigator.clipboard?.writeText(textToCopy)
                      setCopiedEmail(true)
                      setTimeout(() => setCopiedEmail(false), 2000)
                    }}
                  >
                    {copiedEmail ? <Check size={13} color="#059669" /> : <Copy size={13} />}
                    {copiedEmail ? 'Copied!' : 'Copy Email'}
                  </button>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-subtle)', marginBottom: 6 }}>
                  <strong>To:</strong> {ticket.outreach_template.to_office} (<code className="mono">{ticket.outreach_template.to_email}</code>)
                  <br />
                  <strong>Subject:</strong> {ticket.outreach_template.subject}
                </div>
                <pre
                  style={{
                    margin: 0,
                    whiteSpace: 'pre-wrap',
                    fontFamily: 'inherit',
                    fontSize: 12.5,
                    lineHeight: 1.55,
                    background: '#fff',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    padding: 11,
                    color: 'var(--text)',
                  }}
                >
                  {ticket.outreach_template.body}
                </pre>
              </div>
            )}
          </div>

          {/* Right Sidebar: Office Contact, AI Reasoning Trace, Confidence & Entities */}
          <div style={{ display: 'grid', gap: 16 }}>
            {routedDept && (
              <div className="card" style={{ padding: 18 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <ShieldCheck size={18} color={routedDept.color} />
                  <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 700 }}>Destination Office Contact</h3>
                </div>
                <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--text-muted)' }}>{routedDept.tagline}</p>
                <div style={{ display: 'grid', gap: 6, fontSize: 12.5, color: 'var(--text-muted)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: '#3730a3', fontWeight: 700 }}>
                    <UserCheck size={14} /> {routedDept.primary_contact_role}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <Clock size={14} /> {routedDept.hours}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <MapPin size={14} /> {routedDept.location}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <Phone size={14} /> {routedDept.phone} • {routedDept.contact_email}
                  </div>
                </div>
              </div>
            )}

            <div className="card" style={{ padding: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <Bot size={18} color="#4f46e5" />
                <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 700 }}>AI Triage Reasoning Pipeline</h3>
              </div>
              <div style={{ display: 'grid', gap: 8 }}>
                {ticket.reasoning_pipeline.map((st, idx) => (
                  <div
                    key={st.stage}
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: 9,
                      padding: '8px 10px',
                      background: st.status === 'flagged' ? 'var(--rose-soft)' : 'var(--surface-muted)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, fontWeight: 700 }}>
                      <span>{idx + 1}. {st.stage}</span>
                      <span className="mono" style={{ color: 'var(--text-subtle)', fontWeight: 500 }}>{st.latency_ms}ms</span>
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>{st.summary}</div>
                  </div>
                ))}
                <div style={{ fontSize: 11.5, color: 'var(--text-subtle)', paddingTop: 2 }}>
                  <Sparkles size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  {ticket.llm_status_detail}
                </div>
              </div>
            </div>

            <div className="card" style={{ padding: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <Layers size={18} color="#0d9488" />
                <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 700 }}>Department Confidence Scores</h3>
              </div>
              <div style={{ display: 'grid', gap: 10 }}>
                {ticket.department_scores.slice(0, 4).map((ds) => (
                  <div key={ds.department_id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                      <span>{ds.department_name}</span>
                      <span className="mono">{Math.round(ds.score * 100)}%</span>
                    </div>
                    <div className="bar-track">
                      <div
                        className="bar-fill"
                        style={{
                          width: `${Math.max(4, Math.round(ds.score * 100))}%`,
                          background: ds.department_id === ticket.primary_department_id ? 'var(--brand)' : '#94a3b8',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {ticket.extracted_entities.length > 0 && (
              <div className="card" style={{ padding: 18 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 8 }}>Extracted Entities</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {ticket.extracted_entities.map((ent, idx) => (
                    <span
                      key={`${ent.kind}-${idx}`}
                      className="pill"
                      style={{ background: '#f1f5f9', border: '1px solid var(--border)', color: 'var(--text)', fontSize: 11.5 }}
                    >
                      <span style={{ color: 'var(--text-subtle)' }}>{ent.kind}:</span>
                      <strong>{ent.value}</strong>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

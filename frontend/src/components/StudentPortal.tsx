import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  Copy,
  ExternalLink,
  FileCheck2,
  HelpCircle,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Send,
  ShieldCheck,
  UserCheck,
  Zap,
} from 'lucide-react'
import { api } from '../api'
import type { DepartmentInfo, StudentContext, TicketRecord } from '../types'
import { FlowerLotusIcon } from './FlowerLotusIcon'

function formatDuration(minutes: number): string {
  if (minutes >= 60) {
    const hrs = Math.round((minutes / 60) * 10) / 10
    return `${hrs} h`
  }
  return `${minutes} min`
}

interface Props {
  tickets?: TicketRecord[]
  departments: DepartmentInfo[]
  onTicketCreated?: (ticket: TicketRecord) => void
  onTicketUpdated: () => void
  prefillPrompt?: { text: string; key: number } | null
  onOpenDirectory?: () => void
}

type PresetGroup = 'IT & Access' | 'Finances' | 'Academics & Career' | 'Campus & Housing' | 'Support & Urgent'

const PRESET_GROUPS: ('All' | PresetGroup)[] = [
  'All',
  'IT & Access',
  'Finances',
  'Academics & Career',
  'Campus & Housing',
  'Support & Urgent',
]

interface PresetOption {
  id: string
  group: PresetGroup
  category: string
  title: string
  subtitle: string
  studentType: StudentContext['student_type']
  text: string
}

const EXISTING_ISSUE_OPTIONS: PresetOption[] = [
  {
    id: 'duo_exam',
    group: 'IT & Access',
    category: 'IT & Identity (P1)',
    title: 'Locked out of Duo MFA / Exam Access',
    subtitle: 'New phone, lost authenticator, or Canvas quiz lockout right before an exam.',
    studentType: 'undergraduate',
    text: 'I got a new phone and I am locked out of Duo MFA right before my CS 301 midterm exam starts in 20 minutes!',
  },
  {
    id: 'ambiguous_portal',
    group: 'IT & Access',
    category: 'General / Clarify',
    title: 'Portal or Account Not Working',
    subtitle: 'Unsure which office handles an error, hold, or broken campus portal.',
    studentType: 'undergraduate',
    text: 'My portal is not working',
  },
  {
    id: 'scholarship_hold',
    group: 'Finances',
    category: 'Financial Aid + Bursar',
    title: 'Missing Scholarship & Tuition Hold',
    subtitle: 'Aid has not disbursed yet and a Bursar hold threatens class drop.',
    studentType: 'undergraduate',
    text: 'My FAFSA merit scholarship has not disbursed and now I have a $3,200 tuition hold due by 5pm today before classes get dropped.',
  },
  {
    id: 'calculus_jobs',
    group: 'Academics & Career',
    category: 'Academic + Financial',
    title: 'Failing a Class While Working Two Jobs',
    subtitle: 'Struggling academically due to work hours, tuition stress, or course load.',
    studentType: 'undergraduate',
    text: "I'm failing calculus because I'm working two jobs to pay tuition and I don't know what to do before midterms.",
  },
  {
    id: 'hod_attendance',
    group: 'Academics & Career',
    category: 'Head of Department (HOD)',
    title: 'Attendance & Internal Marks Review',
    subtitle: 'Medical attendance shortage, internal marks review, or project guide change.',
    studentType: 'undergraduate',
    text: 'I had a viral fever and need HOD approval for medical attendance condonation and an internal marks check.',
  },
  {
    id: 'placement_noc',
    group: 'Academics & Career',
    category: 'Training & Placement Cell',
    title: 'Internship NOC Letter / Placement Drive',
    subtitle: 'Company NOC letter, resume check, CGPA eligibility, or interview clash.',
    studentType: 'undergraduate',
    text: 'I received a summer internship offer and need an official NOC letter from the Training and Placement Cell.',
  },
  {
    id: 'transport_bus',
    group: 'Campus & Housing',
    category: 'Transport Department',
    title: 'College Bus Pass, Route or Parking',
    subtitle: 'Apply/renew bus pass, shuttle timing delay, or student parking sticker.',
    studentType: 'undergraduate',
    text: 'I need a new college bus pass for Route 4 and the morning shuttle missed my pickup stop today.',
  },
  {
    id: 'dorm_mold',
    group: 'Campus & Housing',
    category: 'Housing & Facilities',
    title: 'Dorm Leak, Black Mold, or No Heat',
    subtitle: 'Urgent residence hall repair, roommate mediation, or meal plan issue.',
    studentType: 'undergraduate',
    text: 'There is black mold and a leaking pipe in my West Hall dorm room and the heat is not working.',
  },
  {
    id: 'visa_travel',
    group: 'Support & Urgent',
    category: 'International (ISSS)',
    title: 'Urgent F-1 Visa / I-20 Travel Signature',
    subtitle: 'Upcoming flight, SEVIS status check, or CPT/OPT work authorization.',
    studentType: 'international',
    text: 'I need an urgent I-20 travel signature on my F-1 visa because my flight home is next week.',
  },
  {
    id: 'accommodations',
    group: 'Support & Urgent',
    category: 'Accessibility Services',
    title: 'ADHD / Medical Exam Accommodations',
    subtitle: 'Extended test time, distraction-reduced room, or note-taking support.',
    studentType: 'graduate',
    text: 'I have ADHD documentation and need extended exam time accommodations before finals start next week.',
  },
  {
    id: 'crisis_support',
    group: 'Support & Urgent',
    category: 'Wellness & Crisis (24/7)',
    title: 'Overwhelmed, Severe Anxiety, or Crisis',
    subtitle: 'Immediate confidential mental health support & 24/7 crisis care.',
    studentType: 'undergraduate',
    text: 'I feel completely overwhelmed, hopeless, and I am having thoughts of hurting myself.',
  },
]

function departmentToPresetGroup(deptId: string): PresetGroup {
  switch (deptId) {
    case 'it_helpdesk':
      return 'IT & Access'
    case 'financial_aid':
    case 'bursar_billing':
      return 'Finances'
    case 'academic_advising':
    case 'registrar':
    case 'hod_department':
    case 'training_placement':
      return 'Academics & Career'
    case 'housing_dining':
    case 'transport_department':
      return 'Campus & Housing'
    default:
      return 'Support & Urgent'
  }
}

function ticketToPresetOption(t: TicketRecord): PresetOption {
  const cleanMsg = t.student_message.replace(/\s+/g, ' ').trim()
  const title = cleanMsg.length > 34 ? `${cleanMsg.slice(0, 31)}...` : cleanMsg
  const subtitle = cleanMsg.length > 68 ? `${cleanMsg.slice(0, 65)}...` : `Routed to ${t.primary_department_name}.`
  return {
    id: `ticket_${t.id}`,
    group: departmentToPresetGroup(t.primary_department_id),
    category: `${t.ticket_number} • ${t.priority}`,
    title,
    subtitle,
    studentType: t.student_context?.student_type || 'undergraduate',
    text: t.student_message.trim(),
  }
}

export function StudentPortal({ tickets = [], departments, onTicketCreated, onTicketUpdated, prefillPrompt }: Props) {
  const [page, setPage] = useState<'intake' | 'solution'>('intake')
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null)
  const [presetGroup, setPresetGroup] = useState<'All' | PresetGroup>('All')
  const [message, setMessage] = useState('')
  const [context, setContext] = useState<StudentContext>({
    student_name: '',
    student_id: '',
    student_type: 'undergraduate',
    channel: 'web_portal',
  })
  const [profileSelected, setProfileSelected] = useState(false)
  const [useLlm, setUseLlm] = useState(true)
  const [loading, setLoading] = useState(false)
  const [clarifyAnswer, setClarifyAnswer] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [ticket, setTicket] = useState<TicketRecord | null>(null)
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({})
  const [copiedEmail, setCopiedEmail] = useState(false)
  const [showScrollCue, setShowScrollCue] = useState(true)

  useEffect(() => {
    const scrollEl = document.querySelector('.main-scroll')
    if (!scrollEl) return
    const handleScroll = () => {
      setShowScrollCue(scrollEl.scrollTop <= 24)
    }
    handleScroll()
    scrollEl.addEventListener('scroll', handleScroll, { passive: true })
    return () => scrollEl.removeEventListener('scroll', handleScroll)
  }, [page])

  useEffect(() => {
    if (prefillPrompt?.text) {
      setMessage(prefillPrompt.text)
      setSelectedPresetId(null)
      setPage('intake')
    }
  }, [prefillPrompt])

  const existingTexts = new Set(EXISTING_ISSUE_OPTIONS.map((o) => o.text.trim().toLowerCase()))
  const seenTicketTexts = new Set<string>()
  const dynamicTicketOptions: PresetOption[] = []
  for (const t of tickets) {
    if (t.llm_status_detail === 'Initial Campus Benchmark Dataset (Hybrid NLP)') continue
    const key = t.student_message.trim().toLowerCase()
    if (!key || existingTexts.has(key) || seenTicketTexts.has(key)) continue
    seenTicketTexts.add(key)
    dynamicTicketOptions.push(ticketToPresetOption(t))
  }
  const allScenarioOptions = [...dynamicTicketOptions, ...EXISTING_ISSUE_OPTIONS]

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
      onTicketCreated?.(res)
      setCheckedSteps({})
      setCopiedEmail(false)
      setPage('solution')
      document.querySelector('.main-scroll')?.scrollTo({ top: 0, behavior: 'smooth' })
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
    setProfileSelected(true)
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
      onTicketCreated?.(updated)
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
    <div style={{ display: 'grid', gap: 12 }}>
      {/* PAGE 1: Section 1 (Hero + Intake Form) -> Section 2 (Centered Common Scenarios) */}
      {page === 'intake' && (
        <>
          <section className="intake-hero-section">
            <div className="hero-header" data-particle-avoid="true" style={{ marginTop: 0 }}>
              <h1 className="hero-title">Solace</h1>
              <p className="hero-subtitle">
                Reach the right campus support office quickly — instant triage, self-service steps, and zero-repeat routing.
              </p>
            </div>

            {/* Primary Intake Workspace */}
            <div className="intake-card">
            <div style={{ marginBottom: 16 }}>
              <h2 style={{ margin: '0 0 4px', fontSize: 20, fontWeight: 800 }}>
                Tell us your issue.
              </h2>
              <p style={{ margin: 0, fontSize: 14.5, color: '#1e293b', lineHeight: 1.45 }}>
                Include any deadlines, course codes, or what you have already tried—we will route it and build your action plan.
              </p>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="intake-grid">
                {/* Left: Issue Textarea + Primary Action */}
                <div className="intake-main">
                  <textarea
                    className="textarea"
                    rows={6}
                    style={{ flex: 1, minHeight: 158, resize: 'vertical', lineHeight: 1.55 }}
                    placeholder="Describe your issue, relevant course codes, or deadlines..."
                    value={message}
                    onChange={(e) => {
                      setSelectedPresetId(null)
                      setMessage(e.target.value)
                    }}
                  />

                  <div className="intake-footer">
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--text-muted)', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={useLlm}
                        onChange={(e) => setUseLlm(e.target.checked)}
                      />
                      Use Live AI (with automatic local fallback)
                    </label>

                    <button
                      className="btn btn-primary"
                      type="submit"
                      disabled={loading || message.trim().length < 3}
                      style={{ padding: '11px 20px', fontSize: 14 }}
                    >
                      {loading ? <Loader2 size={17} className="spin" /> : <Send size={16} />}
                      {loading ? 'Analyzing & Building Solution...' : 'Analyze & Proceed to Solution'}
                      {!loading && <ArrowRight size={16} />}
                    </button>
                  </div>
                </div>

                {/* Right: Compact Student Context Panel */}
                <div className="intake-details-panel">
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-subtle)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Student Context
                  </div>
                  <div className="form-two-col">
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
                    <div style={{ gridColumn: '1 / -1' }}>
                      <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: 'var(--text-subtle)', marginBottom: 4 }}>
                        Student Profile
                      </label>
                      <select
                        className="select"
                        value={profileSelected ? context.student_type : ''}
                        onChange={(e) => {
                          setProfileSelected(true)
                          setContext({ ...context, student_type: e.target.value as StudentContext['student_type'] })
                        }}
                      >
                        <option value="" disabled />
                        <option value="undergraduate">Undergraduate</option>
                        <option value="graduate">Graduate</option>
                        <option value="international">International (F-1/J-1)</option>
                        <option value="online">Online Learner</option>
                        <option value="prospective">Prospective</option>
                      </select>
                    </div>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-subtle)', lineHeight: 1.4 }}>
                    Used to pre-fill your outreach email and tailor department routing.
                  </div>
                </div>
              </div>
            </form>

            {error && (
              <div style={{ marginTop: 12, padding: 10, borderRadius: 10, background: 'var(--rose-soft)', color: '#9f1239', fontSize: 13 }}>
                {error}
              </div>
            )}
            </div>

            <button
              type="button"
              data-particle-avoid="true"
              onClick={() => document.getElementById('scenarios-section')?.scrollIntoView({ behavior: 'smooth' })}
              aria-label="Scroll to Common Student Support Scenarios"
              style={{
                position: 'absolute',
                left: '50%',
                bottom: 34,
                transform: 'translateX(-50%)',
                background: 'transparent',
                border: 'none',
                padding: 6,
                cursor: 'pointer',
                display: 'inline-flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: showScrollCue ? 2 : 0,
                opacity: 0.88,
                transition: 'bottom 0.25s ease, gap 0.25s ease',
              }}
            >
              <FlowerLotusIcon size={50} color="var(--brand)" />
              <span
                style={{
                  display: 'inline-flex',
                  maxHeight: showScrollCue ? 24 : 0,
                  overflow: 'hidden',
                  opacity: showScrollCue ? 1 : 0,
                  transition: 'opacity 0.25s ease, max-height 0.25s ease',
                }}
              >
                <ChevronDown size={22} strokeWidth={2.5} color="var(--brand)" className="scroll-cue-arrow" />
              </span>
            </button>
          </section>

          {/* Common Student Support Scenarios (Dedicated Below-the-Fold Section) */}
          <section id="scenarios-section" style={{ paddingTop: 0, paddingBottom: 4 }}>
            <div data-particle-avoid="true" style={{ textAlign: 'center', width: 'fit-content', maxWidth: 680, margin: '0 auto' }}>
              <h2 style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em' }}>
                Common Student Support Scenarios
              </h2>
              <p style={{ margin: 0, fontSize: 14.5, color: '#1e293b', lineHeight: 1.45 }}>
                Click <strong>Fill Form</strong> to customize above or <strong>Solve Now</strong> for an instant action plan.
              </p>
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 14, marginBottom: 18 }}>
              <div className="filter-pills" role="tablist" aria-label="Filter common student situations">
                {PRESET_GROUPS.map((grp) => (
                  <button
                    key={grp}
                    type="button"
                    className={`filter-pill ${presetGroup === grp ? 'active' : ''}`}
                    onClick={() => setPresetGroup(grp)}
                  >
                    {grp}
                  </button>
                ))}
              </div>
            </div>

            <div className="preset-grid">
              {allScenarioOptions.filter((opt) => presetGroup === 'All' || opt.group === presetGroup).map((opt) => {
                const isSelected = selectedPresetId === opt.id
                return (
                  <div key={opt.id} className={`preset-card ${isSelected ? 'selected' : ''}`}>
                    <div>
                      <span
                        className="pill"
                        style={{
                          background: '#fff',
                          border: '1px solid var(--border)',
                          fontSize: 10.5,
                          padding: '2px 8px',
                          marginBottom: 7,
                          whiteSpace: 'nowrap',
                          maxWidth: '100%',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {opt.category}
                      </span>
                      <div
                        style={{
                          fontWeight: 700,
                          fontSize: 13.5,
                          lineHeight: 1.35,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                        title={opt.title}
                      >
                        {opt.title}
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: 'var(--text-muted)',
                          marginTop: 5,
                          lineHeight: 1.45,
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}
                      >
                        {opt.subtitle}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 8, paddingTop: 4 }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ flex: 1, fontSize: 12, padding: '6px 10px' }}
                        disabled={loading}
                        onClick={() => {
                          setSelectedPresetId(opt.id)
                          setMessage(opt.text)
                          setProfileSelected(true)
                          setContext((prev) => ({ ...prev, student_type: opt.studentType }))
                          document.querySelector('.main-scroll')?.scrollTo({ top: 0, behavior: 'smooth' })
                        }}
                      >
                        Fill Form
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        style={{ flex: 1, fontSize: 12 }}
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
          </section>
        </>
      )}

      {/* PAGE 2: Clean Solution View — Steps to Resolve FIRST, then Contact, Documents & Outreach */}
      {page === 'solution' && ticket && (
        <div className="two-col-solution">
          {/* Primary Column: Summary -> Steps to Resolve FIRST -> Self-Service -> Outreach */}
          <div className="card-elevated" style={{ padding: 20, display: 'grid', gap: 16 }}>
            {/* Crisis Guardrail Alert (only when triggered) */}
            {ticket.crisis.triggered && (
              <div
                style={{
                  background: 'linear-gradient(135deg, #fff1f2 0%, #ffe4e6 100%)',
                  border: '1.5px solid #fda4af',
                  borderRadius: 12,
                  padding: 15,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#be123c', fontWeight: 800, fontSize: 15 }}>
                  <AlertTriangle size={20} style={{ flexShrink: 0 }} />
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
                        gap: 6,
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

            {/* Clean Routing Summary Header */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                  <span className="mono" style={{ fontSize: 12, fontWeight: 700, background: '#f1f5f9', padding: '3px 8px', borderRadius: 6 }}>
                    {ticket.ticket_number}
                  </span>
                  <span className={`pill prio-${ticket.priority}`}>
                    {ticket.priority} • {formatDuration(ticket.sla_minutes)} target
                  </span>
                  <span className={`pill status-${ticket.status}`}>
                    {ticket.status.charAt(0).toUpperCase() + ticket.status.slice(1).toLowerCase()}
                  </span>
                </div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPage('intake')}>
                  <ArrowLeft size={14} />
                  New / Edit Issue
                </button>
              </div>

              <h1 style={{ margin: 0, fontSize: 21, fontWeight: 800, lineHeight: 1.25 }}>
                {ticket.primary_department_name}
              </h1>

              {routedDept?.primary_contact_role && (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 7,
                    marginTop: 8,
                    padding: '6px 11px',
                    borderRadius: 8,
                    background: 'var(--brand-soft)',
                    color: 'var(--brand-dark)',
                    fontSize: 13,
                    fontWeight: 700,
                  }}
                >
                  <UserCheck size={15} style={{ flexShrink: 0 }} />
                  Who to Contact: {routedDept.primary_contact_role}
                </div>
              )}

              <div
                style={{
                  marginTop: 12,
                  background: 'var(--brand-soft)',
                  border: '1px solid var(--brand-border)',
                  borderRadius: 12,
                  padding: 13,
                  fontSize: 13.5,
                  lineHeight: 1.55,
                  color: 'var(--text)',
                }}
              >
                {ticket.student_response.replace(/\*\*|`/g, '')}
              </div>
            </div>

            {/* Interactive Clarification Loop (only if ambiguous) */}
            {ticket.clarification.needed && (
              <div
                style={{
                  background: 'var(--amber-soft)',
                  border: '1px solid #fde68a',
                  borderRadius: 12,
                  padding: 15,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 14, color: '#92400e', marginBottom: 10 }}>
                  <HelpCircle size={18} style={{ flexShrink: 0 }} />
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
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input
                    className="input"
                    style={{ flex: '1 1 200px' }}
                    placeholder="Or type extra detail to refine..."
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

            {/* 1st PRIORITY: Steps to Resolve This Issue */}
            {ticket.action_plan?.length > 0 && (
              <div style={{ border: '1.5px solid var(--brand-border)', borderRadius: 12, padding: 15, background: '#fff' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, fontWeight: 800 }}>
                    <ClipboardList size={18} color="var(--brand)" style={{ flexShrink: 0 }} />
                    Steps to Resolve Your Issue ({ticket.action_plan.length} Steps)
                  </div>
                  <span className="pill" style={{ background: 'var(--brand-soft)', color: 'var(--brand)' }}>
                    {completedStepsCount} / {ticket.action_plan.length} done
                  </span>
                </div>

                <div style={{ display: 'grid', gap: 8 }}>
                  {ticket.action_plan.map((step, i) => {
                    const done = Boolean(checkedSteps[i])
                    return (
                      <label
                        key={i}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 10,
                          padding: '10px 11px',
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
                          style={{ marginTop: 3, flexShrink: 0 }}
                        />
                        <span
                          className="mono"
                          style={{
                            fontSize: 11.5,
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: 6,
                            background: done ? '#bbf7d0' : 'var(--brand-soft)',
                            color: done ? '#166534' : 'var(--brand-dark)',
                            flexShrink: 0,
                          }}
                        >
                          Step {i + 1}
                        </span>
                        <span
                          style={{
                            textDecoration: done ? 'line-through' : 'none',
                            color: done ? 'var(--text-subtle)' : 'var(--text)',
                            overflowWrap: 'anywhere',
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

            {/* Quick Self-Service Fix (when available) */}
            {ticket.self_service && (
              <div
                style={{
                  background: 'var(--emerald-soft)',
                  border: '1px solid #a7f3d0',
                  borderRadius: 12,
                  padding: 15,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 14, color: '#065f46' }}>
                    <Zap size={17} style={{ flexShrink: 0 }} />
                    Quick Self-Service Fix: {ticket.self_service.title}
                  </div>
                  <span className="pill" style={{ background: '#d1fae5', color: '#065f46' }}>
                    ~{formatDuration(ticket.self_service.estimated_minutes)}
                  </span>
                </div>
                <ol style={{ margin: '0 0 12px', paddingLeft: 20, fontSize: 13, color: '#064e3b', lineHeight: 1.55 }}>
                  {ticket.self_service.steps.map((step, i) => (
                    <li key={i} style={{ marginBottom: 4 }}>{step}</li>
                  ))}
                </ol>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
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
                      Solved My Issue
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Ready-to-Send Outreach Email */}
            {ticket.outreach_template?.body && (
              <div style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 14, background: '#f8fafc' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13.5, fontWeight: 800 }}>
                    <Mail size={15} color="var(--brand)" /> Ready-to-Send Outreach Message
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
                <div style={{ fontSize: 12, color: 'var(--text-subtle)', marginBottom: 6, overflowWrap: 'anywhere' }}>
                  <strong>To:</strong> {ticket.outreach_template.to_office} (<code className="mono">{ticket.outreach_template.to_email}</code>)
                  <br />
                  <strong>Subject:</strong> {ticket.outreach_template.subject}
                </div>
                <pre
                  style={{
                    margin: 0,
                    whiteSpace: 'pre-wrap',
                    overflowWrap: 'anywhere',
                    fontFamily: 'inherit',
                    fontSize: 12.5,
                    lineHeight: 1.55,
                    background: '#fff',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    padding: 10,
                    color: 'var(--text)',
                  }}
                >
                  {ticket.outreach_template.body}
                </pre>
              </div>
            )}
          </div>

          {/* Secondary Column: Other Helpful Details (Office Contact, Multi-Office Breakdown, Documents) */}
          <div style={{ display: 'grid', gap: 16 }}>
            {routedDept && (
              <div className="card" style={{ padding: 18 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <ShieldCheck size={18} color={routedDept.color} style={{ flexShrink: 0 }} />
                  <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 700 }}>Who to Contact & Office Info</h3>
                </div>
                <div style={{ display: 'grid', gap: 7, fontSize: 13, color: 'var(--text-muted)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: 'var(--brand-dark)', fontWeight: 700 }}>
                    <UserCheck size={14} style={{ flexShrink: 0 }} /> {routedDept.primary_contact_role}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <Phone size={14} style={{ flexShrink: 0 }} /> {routedDept.phone}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, overflowWrap: 'anywhere' }}>
                    <Mail size={14} style={{ flexShrink: 0 }} /> {routedDept.contact_email}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <MapPin size={14} style={{ flexShrink: 0 }} /> {routedDept.location}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <Clock size={14} style={{ flexShrink: 0 }} /> {routedDept.hours}
                  </div>
                </div>
              </div>
            )}

            {ticket.documents_to_gather?.length > 0 && (
              <div className="card" style={{ padding: 18 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 14.5, fontWeight: 700, marginBottom: 10 }}>
                  <FileCheck2 size={16} color="#0d9488" /> Documents & Info to Gather
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.6 }}>
                  {ticket.documents_to_gather.map((doc, i) => (
                    <li key={i} style={{ marginBottom: 4 }}>{doc}</li>
                  ))}
                </ul>
              </div>
            )}

            {ticket.issue_breakdown && ticket.issue_breakdown.length > 0 && (
              <div className="card" style={{ padding: 18 }}>
                <div style={{ fontSize: 14.5, fontWeight: 700, marginBottom: 10 }}>
                  Offices Involved & How They Help
                </div>
                <div style={{ display: 'grid', gap: 9 }}>
                  {ticket.issue_breakdown.map((item, idx) => (
                    <div
                      key={`${item.department_id}-${idx}`}
                      style={{
                        border: '1px solid var(--border)',
                        borderRadius: 10,
                        padding: '10px 11px',
                        background: 'var(--surface-muted)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 4 }}>
                        <span className="pill" style={{ background: 'var(--brand-soft)', color: 'var(--brand-dark)', fontSize: 11 }}>{item.category}</span>
                        <span className="pill" style={{ background: '#fff', border: '1px solid var(--border)', fontSize: 11 }}>
                          {item.urgency}
                        </span>
                      </div>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{item.department_name || item.department_id}</div>
                      {item.who_to_contact && (
                        <div style={{ fontSize: 12, color: 'var(--brand-dark)', fontWeight: 600, marginTop: 2 }}>
                          Contact: {item.who_to_contact}
                        </div>
                      )}
                      <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 4 }}>
                        {item.what_they_can_do}
                      </div>
                    </div>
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

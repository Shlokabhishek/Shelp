import { useMemo, useState } from 'react'
import { Activity, Clock, Search, ShieldCheck, Sparkles, Zap } from 'lucide-react'
import type { AnalyticsSummary, DepartmentInfo } from '../types'
import { getDeptIcon } from '../utils/deptIcon'

interface Props {
  analytics: AnalyticsSummary | null
  departments: DepartmentInfo[]
}

type DeptCategory = 'All departments' | 'Academic' | 'Administration' | 'Student Support' | 'Campus Services'

const DEPT_CATEGORIES: DeptCategory[] = [
  'All departments',
  'Academic',
  'Administration',
  'Student Support',
  'Campus Services',
]

const DEPT_CATEGORY_MAP: Record<string, Exclude<DeptCategory, 'All departments'>> = {
  academic_advising: 'Academic',
  registrar: 'Academic',
  placement_cell: 'Academic',
  bursar_billing: 'Administration',
  financial_aid: 'Administration',
  it_helpdesk: 'Administration',
  counseling_crisis: 'Student Support',
  campus_safety: 'Student Support',
  accessibility_services: 'Student Support',
  international_office: 'Student Support',
  housing_dining: 'Campus Services',
  transport_office: 'Campus Services',
}

function formatDuration(minutes: number): string {
  if (minutes >= 60) {
    const hrs = Math.round((minutes / 60) * 10) / 10
    return `${hrs} h`
  }
  return `${minutes} min`
}

export function AnalyticsView({ analytics, departments }: Props) {
  const [deptSearch, setDeptSearch] = useState('')
  const [deptCategory, setDeptCategory] = useState<DeptCategory>('All departments')

  const filteredDepartments = useMemo(() => {
    const q = deptSearch.trim().toLowerCase()
    return departments.filter((d) => {
      if (deptCategory !== 'All departments' && DEPT_CATEGORY_MAP[d.id] !== deptCategory) {
        return false
      }
      if (!q) return true
      return (
        d.name.toLowerCase().includes(q) ||
        d.queue_code.toLowerCase().includes(q) ||
        d.tagline.toLowerCase().includes(q) ||
        d.capabilities.some((c) => c.toLowerCase().includes(q))
      )
    })
  }, [departments, deptSearch, deptCategory])

  if (!analytics) {
    return <div className="analytics-card" style={{ padding: 24 }}>Loading analytics...</div>
  }

  const maxDeptCount = Math.max(1, ...analytics.by_department.map((d) => d.count))

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      {/* Top KPI Cards */}
      <div className="kpi-grid">
        <div className="analytics-card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--text)', fontSize: 14.5, fontWeight: 700 }}>
            <span>Total Triaged Cases</span>
            <Activity size={17} color="var(--brand)" />
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 8 }}>{analytics.total_tickets}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
            {analytics.p1_count} P1 Critical • Avg {analytics.avg_processing_ms}ms triage
          </div>
        </div>

        <div className="analytics-card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--text)', fontSize: 14.5, fontWeight: 700 }}>
            <span>Self-Service Deflection</span>
            <Zap size={17} color="#059669" />
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 8, color: '#059669' }}>
            {Math.round(analytics.deflection_rate * 100)}%
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
            {analytics.deflected_count} resolved without agent wait
          </div>
        </div>

        <div className="analytics-card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--text)', fontSize: 14.5, fontWeight: 700 }}>
            <span>Verified Routing Accuracy</span>
            <ShieldCheck size={17} color="var(--brand)" />
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 8 }}>
            {analytics.routing_accuracy_rate !== null && analytics.routing_accuracy_rate !== undefined
              ? `${Math.round(analytics.routing_accuracy_rate * 100)}%`
              : '—'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
            Across {analytics.reviewed_count} agent-reviewed tickets
          </div>
        </div>

        <div className="analytics-card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--text)', fontSize: 14.5, fontWeight: 700 }}>
            <span>Staff Time Saved</span>
            <Clock size={17} color="#d97706" />
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 8 }}>{analytics.estimated_hours_saved} hrs</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
            Avg confidence {Math.round(analytics.avg_confidence * 100)}%
          </div>
        </div>
      </div>

      {/* Department Distribution & Priority Breakdown */}
      <div className="two-col-student" style={{ alignItems: 'stretch' }}>
        <div className="analytics-card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <Sparkles size={17} color="var(--brand)" />
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Ticket Volume by Campus Department</h3>
          </div>
          <div style={{ display: 'grid', gap: 12 }}>
            {analytics.by_department.map((d) => (
              <div key={d.department_id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 600, marginBottom: 5 }}>
                  <span>{d.department_name}</span>
                  <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {d.count} tickets ({Math.round(d.avg_confidence * 100)}% conf)
                  </span>
                </div>
                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{ width: `${Math.round((d.count / maxDeptCount) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="analytics-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 22 }}>
          {/* 1. Priority Distribution */}
          <div>
            <h3 style={{ margin: '0 0 14px', fontSize: 16, fontWeight: 700 }}>Priority & Status Mix</h3>
            {(() => {
              const prioOrder = ['P1', 'P2', 'P3', 'P4']
              const prioColors: Record<string, string> = {
                P1: '#dc2626',
                P2: '#d97706',
                P3: '#0284c7',
                P4: '#94a3b8',
              }
              const prioMap = new Map(analytics.by_priority.map((p) => [p.priority, p.count]))
              const prioItems = prioOrder.map((k) => ({ priority: k, count: prioMap.get(k) ?? 0 }))
              const totalPrio = Math.max(1, prioItems.reduce((acc, p) => acc + p.count, 0))

              return (
                <div>
                  <div
                    style={{
                      display: 'flex',
                      width: '100%',
                      height: 10,
                      borderRadius: 999,
                      overflow: 'hidden',
                      background: 'var(--surface-muted)',
                      gap: 2,
                      marginBottom: 10,
                    }}
                    role="img"
                    aria-label="Priority distribution bar"
                  >
                    {prioItems
                      .filter((p) => p.count > 0)
                      .map((p) => (
                        <div
                          key={p.priority}
                          title={`${p.priority}: ${p.count}`}
                          style={{
                            width: `${(p.count / totalPrio) * 100}%`,
                            background: prioColors[p.priority],
                            height: '100%',
                          }}
                        />
                      ))}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', fontSize: 12 }}>
                    {prioItems.map((p) => (
                      <span key={p.priority} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)' }}>
                        <span
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: 999,
                            background: prioColors[p.priority],
                            flexShrink: 0,
                          }}
                        />
                        <span style={{ fontWeight: 600, color: 'var(--text)' }}>{p.priority}</span>
                        <span className="mono">{p.count}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )
            })()}
          </div>

          {/* 2. Routing Outcomes */}
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 18 }}>
            <h4 style={{ margin: '0 0 14px', fontSize: 14, fontWeight: 700 }}>Routing Outcomes</h4>
            {(() => {
              const statusMap = new Map(analytics.by_status.map((s) => [s.status, s.count]))
              const outcomes = [
                { key: 'routed', label: 'Routed', color: '#0369a1', bg: 'rgba(224, 242, 254, 0.55)', border: 'rgba(186, 230, 253, 0.85)' },
                { key: 'resolved', label: 'Resolved', color: '#334155', bg: 'rgba(241, 245, 249, 0.75)', border: 'rgba(203, 213, 225, 0.85)' },
                { key: 'escalated', label: 'Escalated', color: '#be123c', bg: 'rgba(255, 241, 242, 0.75)', border: 'rgba(254, 205, 211, 0.85)' },
                { key: 'deflected', label: 'Deflected', color: '#047857', bg: 'rgba(236, 253, 245, 0.75)', border: 'rgba(167, 243, 208, 0.85)' },
              ]
              return (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
                  {outcomes.map((o) => (
                    <div
                      key={o.key}
                      style={{
                        background: o.bg,
                        border: `1px solid ${o.border}`,
                        borderRadius: 10,
                        padding: '9px 8px',
                        textAlign: 'center',
                      }}
                    >
                      <div style={{ fontSize: 20, fontWeight: 800, color: o.color, lineHeight: 1.15 }}>
                        {statusMap.get(o.key) ?? 0}
                      </div>
                      <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-muted)', marginTop: 3 }}>
                        {o.label}
                      </div>
                    </div>
                  ))}
                </div>
              )
            })()}
          </div>

          {/* 3. AI Engine Execution */}
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 18 }}>
            <h4 style={{ margin: '0 0 14px', fontSize: 14, fontWeight: 700 }}>AI Engine Execution Breakdown</h4>
            {(() => {
              const maxEngine = Math.max(1, ...analytics.by_engine.map((e) => e.count))
              return (
                <div style={{ display: 'grid', gap: 10 }}>
                  {analytics.by_engine.map((e) => (
                    <div key={e.engine} style={{ display: 'grid', gap: 4 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                        <span className="mono" style={{ color: 'var(--text)', fontWeight: 600 }}>{e.engine}</span>
                        <strong className="mono" style={{ color: 'var(--brand-dark)' }}>{e.count}</strong>
                      </div>
                      <div className="bar-track" style={{ height: 7 }}>
                        <div
                          className="bar-fill"
                          style={{
                            width: `${Math.round((e.count / maxEngine) * 100)}%`,
                            background: 'var(--brand)',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )
            })()}
          </div>
        </div>
      </div>

      {/* Campus Support Directory */}
      <div style={{ display: 'grid', gap: 14 }}>
        <h3 style={{ margin: '4px 0 0', fontSize: 17, fontWeight: 800 }}>
          Supported Campus Routing Queues ({departments.length} Offices)
        </h3>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ position: 'relative', flex: '1 1 280px', maxWidth: 420 }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: 13,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--brand)',
                zIndex: 2,
                pointerEvents: 'none',
              }}
            />
            <input
              className="input"
              style={{ paddingLeft: 38, background: 'rgba(255, 255, 255, 0.8)' }}
              placeholder="Search departments or services..."
              value={deptSearch}
              onChange={(e) => setDeptSearch(e.target.value)}
            />
          </div>

          <div className="filter-pills" role="tablist" aria-label="Filter campus departments">
            {DEPT_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`filter-pill ${deptCategory === cat ? 'active' : ''}`}
                onClick={() => setDeptCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="dept-row-list">
          {filteredDepartments.length === 0 ? (
            <div className="analytics-card" style={{ padding: 22, textAlign: 'center', color: 'var(--text-subtle)', fontSize: 13.5 }}>
              No departments match your search or filter.
            </div>
          ) : (
            filteredDepartments.map((d) => (
              <div key={d.id} className="dept-row">
                <div className="dept-row-left">
                  <div className="queue-icon-tile" style={{ width: 40, height: 40 }}>
                    {getDeptIcon(d.id, 19)}
                  </div>
                  <div className="dept-row-main">
                    <div className="dept-row-title-line">
                      <span style={{ fontWeight: 800, fontSize: 14.5, color: 'var(--text)' }}>{d.name}</span>
                      <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-subtle)', fontWeight: 500 }}>
                        {d.queue_code}
                      </span>
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.45 }}>
                      {d.tagline}
                    </div>
                  </div>
                </div>

                <div className="dept-row-right">
                  <span
                    className="pill"
                    style={{
                      background: d.active_tickets > 0 ? 'var(--brand-soft)' : 'rgba(241, 245, 249, 0.9)',
                      color: d.active_tickets > 0 ? 'var(--brand-dark)' : 'var(--text-subtle)',
                      border: `1px solid ${d.active_tickets > 0 ? 'var(--brand-border)' : 'var(--border)'}`,
                      fontSize: 11.5,
                      padding: '2px 9px',
                    }}
                  >
                    <strong>{d.active_tickets}</strong> active
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--text-subtle)' }}>
                    <Clock size={12} color="var(--brand)" />
                    Response: <strong style={{ color: 'var(--text)' }}>{formatDuration(d.default_sla_minutes)}</strong>
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

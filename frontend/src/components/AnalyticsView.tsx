import { Activity, Clock, ShieldCheck, Sparkles, Zap } from 'lucide-react'
import type { AnalyticsSummary, DepartmentInfo } from '../types'

interface Props {
  analytics: AnalyticsSummary | null
  departments: DepartmentInfo[]
}

export function AnalyticsView({ analytics, departments }: Props) {
  if (!analytics) {
    return <div className="card" style={{ padding: 24 }}>Loading analytics...</div>
  }

  const maxDeptCount = Math.max(1, ...analytics.by_department.map((d) => d.count))

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      {/* Top KPI Cards */}
      <div className="kpi-grid">
        <div className="card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-subtle)', fontSize: 12.5, fontWeight: 600 }}>
            <span>Total Triaged Cases</span>
            <Activity size={16} color="#4f46e5" />
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 6 }}>{analytics.total_tickets}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
            {analytics.p1_count} P1 Critical • Avg {analytics.avg_processing_ms}ms triage
          </div>
        </div>

        <div className="card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-subtle)', fontSize: 12.5, fontWeight: 600 }}>
            <span>Self-Service Deflection</span>
            <Zap size={16} color="#059669" />
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 6, color: '#059669' }}>
            {Math.round(analytics.deflection_rate * 100)}%
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
            {analytics.deflected_count} resolved without agent wait
          </div>
        </div>

        <div className="card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-subtle)', fontSize: 12.5, fontWeight: 600 }}>
            <span>Verified Routing Accuracy</span>
            <ShieldCheck size={16} color="#0284c7" />
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 6 }}>
            {analytics.routing_accuracy_rate !== null && analytics.routing_accuracy_rate !== undefined
              ? `${Math.round(analytics.routing_accuracy_rate * 100)}%`
              : '—'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
            Across {analytics.reviewed_count} agent-reviewed tickets
          </div>
        </div>

        <div className="card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-subtle)', fontSize: 12.5, fontWeight: 600 }}>
            <span>Staff Time Saved</span>
            <Clock size={16} color="#d97706" />
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 6 }}>{analytics.estimated_hours_saved} hrs</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
            Avg confidence {Math.round(analytics.avg_confidence * 100)}%
          </div>
        </div>
      </div>

      {/* Department Distribution & Priority Breakdown */}
      <div className="two-col-student">
        <div className="card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <Sparkles size={17} color="#4f46e5" />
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
                    style={{ width: `${Math.round((d.count / maxDeptCount) * 100)}%`, background: 'var(--brand)' }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card" style={{ padding: 20, display: 'grid', gap: 16 }}>
          <div>
            <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 700 }}>Priority & Status Mix</h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
              {analytics.by_priority.map((p) => (
                <span key={p.priority} className={`pill prio-${p.priority}`}>
                  {p.priority}: {p.count}
                </span>
              ))}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {analytics.by_status.map((s) => (
                <span key={s.status} className={`pill status-${s.status}`}>
                  {s.status}: {s.count}
                </span>
              ))}
            </div>
          </div>

          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
            <h4 style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 700 }}>AI Engine Execution Breakdown</h4>
            <div style={{ display: 'grid', gap: 8 }}>
              {analytics.by_engine.map((e) => (
                <div key={e.engine} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span className="mono">{e.engine}</span>
                  <strong>{e.count}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Campus Support Directory */}
      <div>
        <h3 style={{ margin: '4px 0 12px', fontSize: 16.5, fontWeight: 800 }}>
          Supported Campus Routing Queues ({departments.length} Offices)
        </h3>
        <div className="dept-grid">
          {departments.map((d) => (
            <div key={d.id} className="card" style={{ padding: 16, borderTop: `3px solid ${d.color}` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div style={{ fontWeight: 700, fontSize: 14.5 }}>{d.name}</div>
                <span className="mono" style={{ fontSize: 11, background: '#f1f5f9', padding: '2px 6px', borderRadius: 5 }}>
                  {d.queue_code}
                </span>
              </div>
              <p style={{ margin: '6px 0 10px', fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>
                {d.tagline}
              </p>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-subtle)' }}>
                <span>Default SLA: {d.default_sla_minutes}m</span>
                <span><strong>{d.active_tickets}</strong> active</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

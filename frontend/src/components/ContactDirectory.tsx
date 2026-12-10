import { useMemo, useState } from 'react'
import { ArrowRight, Clock, Mail, MapPin, Phone, Search, UserCheck } from 'lucide-react'
import type { DepartmentInfo } from '../types'

interface Props {
  departments: DepartmentInfo[]
  onSelectOfficeForHelp: (dept: DepartmentInfo) => void
}

export function ContactDirectory({ departments, onSelectOfficeForHelp }: Props) {
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return departments
    return departments.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.primary_contact_role.toLowerCase().includes(q) ||
        d.tagline.toLowerCase().includes(q) ||
        d.common_issues.some((i) => i.toLowerCase().includes(q)) ||
        d.capabilities.some((c) => c.toLowerCase().includes(q))
    )
  }, [departments, query])

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div className="card-elevated" style={{ padding: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 21, fontWeight: 800, letterSpacing: '-0.02em' }}>
              Who to Contact for Which Issue
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--text-muted)' }}>
              Quick campus directory mapping every student issue to the exact authority (HOD, Finance, Transport, Placement, Exam Cell, Hostel Warden, IT, and more).
            </p>
          </div>
          <div style={{ position: 'relative', minWidth: 290, flex: '0 1 360px' }}>
            <Search size={15} style={{ position: 'absolute', left: 11, top: 11, color: 'var(--text-subtle)' }} />
            <input
              className="input"
              style={{ paddingLeft: 34 }}
              placeholder="Search HOD, bus pass, fee receipt, NOC, hall ticket..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="dept-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))' }}>
        {filtered.map((d) => (
          <div
            key={d.id}
            className="card-elevated"
            style={{
              padding: 18,
              borderTop: `4px solid ${d.color}`,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <div style={{ display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div style={{ fontSize: 16, fontWeight: 800, lineHeight: 1.25 }}>{d.name}</div>
                <span className="mono" style={{ fontSize: 11, background: '#f1f5f9', padding: '2px 7px', borderRadius: 5, flexShrink: 0 }}>
                  {d.queue_code}
                </span>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 10px',
                  borderRadius: 9,
                  background: 'var(--brand-soft)',
                  color: '#3730a3',
                  fontSize: 12.5,
                  fontWeight: 700,
                }}
              >
                <UserCheck size={15} style={{ flexShrink: 0 }} />
                <span>Who to contact: {d.primary_contact_role}</span>
              </div>

              <div>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-subtle)', textTransform: 'uppercase', marginBottom: 5 }}>
                  Contact for these issues:
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: 'var(--text)', lineHeight: 1.55 }}>
                  {(d.common_issues.length > 0 ? d.common_issues : d.capabilities).map((issue, idx) => (
                    <li key={idx} style={{ marginBottom: 3 }}>{issue}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, display: 'grid', gap: 6 }}>
              <div style={{ display: 'grid', gap: 4, fontSize: 12, color: 'var(--text-muted)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Mail size={13} /> <code className="mono">{d.contact_email}</code> • <Phone size={13} /> {d.phone}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <MapPin size={13} /> {d.location}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Clock size={13} /> {d.hours} (SLA: {d.default_sla_minutes}m)
                </div>
              </div>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ marginTop: 4, width: '100%' }}
                onClick={() => onSelectOfficeForHelp(d)}
              >
                Raise Issue for {d.primary_contact_role.split('/')[0].trim()}
                <ArrowRight size={13} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

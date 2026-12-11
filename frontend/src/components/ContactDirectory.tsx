import { useMemo, useState } from 'react'
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Mail,
  Phone,
  Search,
  UserCheck,
} from 'lucide-react'
import type { DepartmentInfo } from '../types'
import { getDeptIcon } from '../utils/deptIcon'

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
    <div style={{ display: 'grid', gap: 20 }}>
      <div
        className="intake-card"
        style={{
          padding: '22px 24px',
          background: 'linear-gradient(145deg, rgba(255, 255, 255, 0.72) 0%, rgba(255, 255, 255, 0.48) 100%)',
          backdropFilter: 'blur(24px) saturate(190%)',
          WebkitBackdropFilter: 'blur(24px) saturate(190%)',
          border: '1px solid rgba(255, 255, 255, 0.86)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 21, fontWeight: 800, letterSpacing: '-0.02em' }}>
              Who to Contact for Which Issue
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--text-muted)' }}>
              Quick campus directory mapping every student issue to the exact authority (HOD, Finance, Transport, Placement, Exam Cell, Hostel Warden, IT, and more).
            </p>
          </div>
          <div style={{ position: 'relative', minWidth: 0, width: '100%', flex: '1 1 280px', maxWidth: 420 }}>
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
              style={{ paddingLeft: 38, background: 'rgba(255, 255, 255, 0.76)' }}
              placeholder="Search HOD, bus pass, fee receipt, NOC, hall ticket..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="contact-grid">
        {filtered.map((d) => (
          <div key={d.id} className="contact-card">
            <div className="contact-card-body">
              <div className="contact-card-header">
                <div className="contact-icon-tile">{getDeptIcon(d.id)}</div>

                <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                    <h2 style={{ margin: 0, fontSize: 17.5, fontWeight: 800, lineHeight: 1.25, letterSpacing: '-0.015em' }}>
                      {d.name}
                    </h2>
                    <span
                      className="mono"
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        background: 'var(--brand-soft)',
                        color: 'var(--brand-dark)',
                        border: '1px solid var(--brand-border)',
                        padding: '3px 9px',
                        borderRadius: 999,
                        flexShrink: 0,
                      }}
                    >
                      {d.queue_code}
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '6px 11px',
                      borderRadius: 10,
                      background: 'var(--brand-soft)',
                      border: '1px solid var(--brand-border)',
                      color: 'var(--brand-dark)',
                      fontSize: 12.5,
                      fontWeight: 600,
                      width: 'fit-content',
                      maxWidth: '100%',
                    }}
                  >
                    <UserCheck size={14} style={{ flexShrink: 0 }} />
                    <span>
                      <strong>Who to contact:</strong> {d.primary_contact_role}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: 'var(--text-subtle)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    marginBottom: 9,
                  }}
                >
                  Contact for these issues:
                </div>
                <div style={{ display: 'grid', gap: 7 }}>
                  {(d.common_issues.length > 0 ? d.common_issues : d.capabilities).map((issue, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 9,
                        fontSize: 13,
                        color: 'var(--text)',
                        lineHeight: 1.45,
                      }}
                    >
                      <CheckCircle2
                        size={15}
                        style={{ color: 'var(--brand)', flexShrink: 0, marginTop: 2 }}
                      />
                      <span>{issue}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="contact-card-footer">
              <div className="contact-meta-row">
                <span className="contact-meta-item">
                  <Mail size={14} color="var(--brand)" style={{ flexShrink: 0 }} />
                  <code className="mono">{d.contact_email}</code>
                </span>
                <span className="contact-meta-divider" aria-hidden="true" />
                <span className="contact-meta-item">
                  <Phone size={14} color="var(--brand)" style={{ flexShrink: 0 }} />
                  <span>{d.phone}</span>
                </span>
                <span className="contact-meta-divider" aria-hidden="true" />
                <span className="contact-meta-item">
                  <Clock size={14} color="var(--brand)" style={{ flexShrink: 0 }} />
                  <span>
                    {d.hours} (SLA: {d.default_sla_minutes}m)
                  </span>
                </span>
              </div>

              <button
                type="button"
                className="btn btn-primary"
                style={{ width: '100%', padding: '11px 18px', fontSize: 13.5 }}
                onClick={() => onSelectOfficeForHelp(d)}
              >
                Raise Issue for {d.primary_contact_role.split('/')[0].trim()}
                <ArrowRight size={15} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

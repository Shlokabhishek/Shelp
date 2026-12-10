import { useCallback, useEffect, useState } from 'react'
import { BarChart3, BookUser, Compass, ExternalLink, Github, Headset, Inbox, Settings2 } from 'lucide-react'
import { api } from './api'
import { AgentWorkspace } from './components/AgentWorkspace'
import { AnalyticsView } from './components/AnalyticsView'
import { ContactDirectory } from './components/ContactDirectory'
import { SettingsModal } from './components/SettingsModal'
import { StudentPortal } from './components/StudentPortal'
import type { AnalyticsSummary, DepartmentInfo, HealthInfo, TicketRecord } from './types'

type Tab = 'student' | 'directory' | 'agent' | 'analytics'

export function App() {
  const [tab, setTab] = useState<Tab>('student')
  const [health, setHealth] = useState<HealthInfo | null>(null)
  const [departments, setDepartments] = useState<DepartmentInfo[]>([])
  const [tickets, setTickets] = useState<TicketRecord[]>([])
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [prefillPrompt, setPrefillPrompt] = useState<{ text: string; key: number } | null>(null)

  const refreshAll = useCallback(async () => {
    try {
      const [h, d, t, a] = await Promise.all([
        api.health(),
        api.departments(),
        api.tickets(),
        api.analytics(),
      ])
      setHealth(h)
      setDepartments(d)
      setTickets(t)
      setAnalytics(a)
    } catch (err) {
      console.error('Failed to load Student_Help ai data:', err)
    }
  }, [])

  useEffect(() => {
    refreshAll()
  }, [refreshAll])

  const openQueueCount = tickets.filter((t) => t.status !== 'resolved' && t.status !== 'deflected').length

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-icon">
              <Compass size={22} />
            </div>
            <div>
              <div className="brand-title">
                Student_Help ai
                <span className="pill" style={{ background: 'var(--brand-soft)', color: 'var(--brand)', fontSize: 11 }}>
                  Student Triage & Routing
                </span>
              </div>
              <div className="brand-sub">
                Help students reach the right campus support quickly • {departments.length || 12} Queues + Crisis Guardrails
              </div>
            </div>
          </div>

          <nav className="nav-tabs" aria-label="Primary Views">
            <button className={`nav-tab ${tab === 'student' ? 'active' : ''}`} onClick={() => setTab('student')}>
              <Headset size={15} />
              Student Help Desk
            </button>
            <button className={`nav-tab ${tab === 'directory' ? 'active' : ''}`} onClick={() => setTab('directory')}>
              <BookUser size={15} />
              Who to Contact
            </button>
            <button className={`nav-tab ${tab === 'agent' ? 'active' : ''}`} onClick={() => setTab('agent')}>
              <Inbox size={15} />
              Triage Queue ({openQueueCount})
            </button>
            <button className={`nav-tab ${tab === 'analytics' ? 'active' : ''}`} onClick={() => setTab('analytics')}>
              <BarChart3 size={15} />
              Routing Intelligence
            </button>
          </nav>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <a
              href="https://github.com/Shlokabhishek/Shelp"
              target="_blank"
              rel="noreferrer"
              className="btn btn-secondary btn-sm"
              style={{ textDecoration: 'none' }}
              title="Open GitHub Repository"
            >
              <Github size={14} />
              GitHub
              <ExternalLink size={12} />
            </a>
            <button className="btn btn-secondary btn-sm" onClick={() => setSettingsOpen(true)}>
              <span
                className="pulse-dot"
                style={{ background: health?.llm_configured ? '#10b981' : '#f59e0b' }}
              />
              <Settings2 size={14} />
              AI Engine ({health?.llm_model || 'Hybrid'})
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        {tab === 'student' && (
          <StudentPortal
            departments={departments}
            onTicketUpdated={refreshAll}
            prefillPrompt={prefillPrompt}
            onOpenDirectory={() => setTab('directory')}
          />
        )}
        {tab === 'directory' && (
          <ContactDirectory
            departments={departments}
            onSelectOfficeForHelp={(dept) => {
              const sampleIssue = dept.common_issues[0] || dept.tagline
              setPrefillPrompt({
                text: `I need help from ${dept.name} (${dept.primary_contact_role}) regarding: ${sampleIssue}`,
                key: Date.now(),
              })
              setTab('student')
            }}
          />
        )}
        {tab === 'agent' && <AgentWorkspace tickets={tickets} departments={departments} onRefresh={refreshAll} />}
        {tab === 'analytics' && <AnalyticsView analytics={analytics} departments={departments} />}
      </main>

      <SettingsModal
        open={settingsOpen}
        health={health}
        onClose={() => setSettingsOpen(false)}
        onUpdated={refreshAll}
      />
    </div>
  )
}

export default App

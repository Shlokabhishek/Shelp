import { useCallback, useEffect, useState } from 'react'
import { Github, Settings } from 'lucide-react'
import { api } from './api'
import { AgentWorkspace } from './components/AgentWorkspace'
import { AnalyticsView } from './components/AnalyticsView'
import { ContactDirectory } from './components/ContactDirectory'
import { FlowerLotusIcon } from './components/FlowerLotusIcon'
import { ParticlesBackground } from './components/ParticlesBackground'
import { SettingsModal } from './components/SettingsModal'
import { StudentPortal } from './components/StudentPortal'
import type { AnalyticsSummary, DepartmentInfo, HealthInfo, TicketRecord } from './types'

type Tab = 'student' | 'directory' | 'agent' | 'analytics'

const TAB_HASHES: Record<Tab, string> = {
  student: '#/home',
  directory: '#/contacts',
  agent: '#/triage-queue',
  analytics: '#/routing-intelligence',
}

function tabFromHash(hash: string): Tab {
  const clean = hash.replace(/^#/, '').replace(/\/+$/, '') || '/home'
  if (clean === '/contacts') return 'directory'
  if (clean === '/triage-queue') return 'agent'
  if (clean === '/routing-intelligence') return 'analytics'
  return 'student'
}

export function App() {
  const [tab, setTab] = useState<Tab>(() => tabFromHash(window.location.hash))
  const [health, setHealth] = useState<HealthInfo | null>(null)
  const [departments, setDepartments] = useState<DepartmentInfo[]>([])
  const [tickets, setTickets] = useState<TicketRecord[]>([])
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [prefillPrompt, setPrefillPrompt] = useState<{ text: string; key: number } | null>(null)

  const refreshAll = useCallback(async () => {
    const [h, d, t, a] = await Promise.allSettled([
      api.health(),
      api.departments(),
      api.tickets(),
      api.analytics(),
    ])
    if (h.status === 'fulfilled') setHealth(h.value)
    else console.error('Failed to load health:', h.reason)

    if (d.status === 'fulfilled') setDepartments(d.value)
    else console.error('Failed to load departments:', d.reason)

    if (t.status === 'fulfilled') setTickets(t.value)
    else console.error('Failed to load tickets:', t.reason)

    if (a.status === 'fulfilled') setAnalytics(a.value)
    else console.error('Failed to load analytics:', a.reason)
  }, [])

  const upsertTicket = useCallback((saved: TicketRecord) => {
    setTickets((prev) => {
      const idx = prev.findIndex((item) => item.id === saved.id)
      if (idx === -1) return [saved, ...prev]
      const next = [...prev]
      next[idx] = saved
      return next
    })
  }, [])

  useEffect(() => {
    refreshAll()
  }, [refreshAll])

  useEffect(() => {
    const targetHash = TAB_HASHES[tab]
    if (!window.location.hash || !Object.values(TAB_HASHES).includes(window.location.hash)) {
      window.history.replaceState(null, '', `/${targetHash}`)
    }

    const onHashChange = () => {
      setTab(tabFromHash(window.location.hash))
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useEffect(() => {
    const scrollEl = document.querySelector('.main-scroll')
    if (scrollEl) {
      scrollEl.scrollTop = 0
    }
  }, [tab])

  const navigateToTab = useCallback(
    (nextTab: Tab) => {
      const nextHash = TAB_HASHES[nextTab]
      if (window.location.hash !== nextHash) {
        window.location.hash = nextHash
      }
      setTab(nextTab)
      refreshAll()
    },
    [refreshAll]
  )

  const openQueueCount = tickets.filter((t) => t.status !== 'resolved' && t.status !== 'deflected').length

  return (
    <>
      <ParticlesBackground />
      <div className="app-shell">
      <div className="topbar-wrap">
        <header className="topbar">
          <div className="topbar-inner">
            <div className="brand-wordmark" style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
              <FlowerLotusIcon size={26} color="var(--brand)" />
              <span>Solace</span>
            </div>

            <div className="topbar-right">
              <nav className="nav-tabs" aria-label="Primary Views">
                <button className={`nav-tab ${tab === 'student' ? 'active' : ''}`} onClick={() => navigateToTab('student')}>
                  Student Help Desk
                </button>
                <button className={`nav-tab ${tab === 'directory' ? 'active' : ''}`} onClick={() => navigateToTab('directory')}>
                  Contacts
                </button>
                <button
                  className={`nav-tab ${tab === 'agent' ? 'active' : ''}`}
                  onClick={() => navigateToTab('agent')}
                  title={`${openQueueCount} open tickets`}
                >
                  Triage Queue
                </button>
                <button className={`nav-tab ${tab === 'analytics' ? 'active' : ''}`} onClick={() => navigateToTab('analytics')}>
                  Routing Intelligence
                </button>
              </nav>

              <div className="header-actions">
                <a
                  href="https://github.com/Shlokabhishek/Shelp"
                  target="_blank"
                  rel="noreferrer"
                  className="glass-icon-btn"
                  aria-label="Open GitHub Repository"
                  title="GitHub Repository"
                >
                  <Github size={16} />
                </a>
                <button
                  type="button"
                  className="glass-icon-btn"
                  onClick={() => setSettingsOpen(true)}
                  aria-label="AI Engine Settings"
                  title={`AI Engine (${health?.llm_model || 'Hybrid'})`}
                >
                  <Settings size={16} />
                </button>
              </div>
            </div>
          </div>
        </header>
      </div>

      <div className="main-scroll">
        <main className="main-container">
          {tab === 'student' && (
            <StudentPortal
              tickets={tickets}
              departments={departments}
              onTicketCreated={upsertTicket}
              onTicketUpdated={refreshAll}
              prefillPrompt={prefillPrompt}
              onOpenDirectory={() => navigateToTab('directory')}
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
                navigateToTab('student')
              }}
            />
          )}
          {tab === 'agent' && (
            <AgentWorkspace
              tickets={tickets}
              departments={departments}
              onTicketUpdated={upsertTicket}
              onRefresh={refreshAll}
            />
          )}
          {tab === 'analytics' && <AnalyticsView analytics={analytics} departments={departments} />}
        </main>
      </div>

      <SettingsModal
        open={settingsOpen}
        health={health}
        onClose={() => setSettingsOpen(false)}
        onUpdated={refreshAll}
      />
      </div>
    </>
  )
}

export default App

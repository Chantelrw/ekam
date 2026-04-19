import { useState, useEffect } from 'react'
import Sidebar from './components/Sidebar'
import Board from './components/Board'
import ActivityFeed from './components/ActivityFeed'
import TopBar from './components/TopBar'
import ServerHealth from './components/ServerHealth'
import Tickets from './components/Tickets'
import Customers from './components/Customers'
import Team from './components/Team'
import Repos from './components/Repos'
import Login from './components/Login'
import Profile from './components/Profile'

export type View = 'board' | 'servers' | 'customers' | 'tickets' | 'team' | 'repos' | 'profile'

export default function App() {
  const [view, setView] = useState<View>('board')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [activityOpen, setActivityOpen] = useState(true)
  const [user, setUser]   = useState<any>(null)
  const [checking, setChecking] = useState(true)
  const [showWelcome, setShowWelcome] = useState(false)

  useEffect(() => {
    fetch('/api/auth/me', { credentials: 'include' })
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data) setUser(data) })
      .finally(() => setChecking(false))
  }, [])

  const handleLogin = (userData: any) => {
    setUser(userData)
    setShowWelcome(true)
    setTimeout(() => setShowWelcome(false), 10000)
  }

  if (checking) return null
  if (!user) return <Login onLogin={handleLogin} />
 
  return (
    <div style={{
      display: 'flex',
      height: '100vh',
      width: '100vw',
      overflow: 'hidden',
      background: 'var(--bg-base)',
    }}>
      <Sidebar
        view={view}
        setView={setView}
        open={sidebarOpen}
        setOpen={setSidebarOpen}
      />
      <div style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        transition: 'all 0.25s ease',
      }}>
        <TopBar
          view={view}
          sidebarOpen={sidebarOpen}
          activityOpen={activityOpen}
          onToggleActivity={() => setActivityOpen(o => !o)}
        />
        <div style={{
          flex: 1,
          display: 'flex',
          overflow: 'hidden',
        }}>
          <main style={{
            flex: 1,
            overflow: 'auto',
            padding: '24px',
            transition: 'all 0.25s ease',
          }}>
            {view === 'board' && <Board user={user}/>}
            {view === 'servers' && <ServerHealth />}
            {view === 'customers' && <Customers />}
            {view === 'tickets' && <Tickets />}
            {view === 'team' && <Team />}
            {view === 'repos' && <Repos />}
            {view === 'profile' && <Profile user={user}/>}
          </main>
          <ActivityFeed
            open={activityOpen}
            setOpen={setActivityOpen}
          />
        </div>
      </div>
      {/* Welcome overlay */}
      {showWelcome && (
        <div
          onClick={() => setShowWelcome(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 1000,
            background: '#060a0ecc',
            backdropFilter: 'blur(6px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            animation: 'fadeIn 0.4s ease',
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              background: '#0a1018',
              border: '1px solid #1a2a38',
              borderRadius: 16, padding: '40px 48px',
              maxWidth: 420, width: '100%',
              textAlign: 'center',
              boxShadow: '0 0 60px #00d4ff08, 0 24px 48px #00000080',
              position: 'relative',
            }}
          >
            {/* Triangle mark */}
            <svg width="40" height="46" viewBox="0 0 28 32" style={{ marginBottom: 20 }}>
              <polygon points="14,1 27,31 1,31" fill="none" stroke="#00d4ff" strokeWidth="1.8"/>
              <polygon points="14,9 23,28 5,28" fill="none" stroke="#00d4ff" strokeWidth="0.6" opacity="0.25"/>
              <circle cx="14" cy="22" r="4" fill="#00d4ff"/>
              <circle cx="14" cy="22" r="1.8" fill="#080810"/>
              <circle cx="14" cy="1" r="1.8" fill="#00d4ff" opacity="0.85"/>
            </svg>

            <div style={{ fontSize: 22, fontWeight: 500, color: '#00d4ff', marginBottom: 8, letterSpacing: '-0.02em' }}>
              Welcome back, {user.name}
            </div>
            <div style={{ fontSize: 13, color: '#4a6a7a', marginBottom: 28, lineHeight: 1.6 }}>
              You're signed in as{' '}
              <span style={{ color: '#00d4ff', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                {user.role.replace('_', ' ')}
              </span>
            </div>

            {/* Progress bar */}
            <div style={{
              height: 2, background: '#1a2a38',
              borderRadius: 1, overflow: 'hidden', marginBottom: 16,
            }}>
              <div style={{
                height: '100%', background: '#00d4ff',
                borderRadius: 1,
                animation: 'shrink 10s linear forwards',
              }} />
            </div>

            <div style={{ fontSize: 11, color: '#4a6a7a', fontFamily: 'var(--font-mono)', letterSpacing: '0.06em' }}>
              CLICK ANYWHERE TO DISMISS
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
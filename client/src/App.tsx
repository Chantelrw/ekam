import { useState } from 'react'
import Sidebar from './components/Sidebar'
import Board from './components/Board'
import ActivityFeed from './components/ActivityFeed'
import TopBar from './components/TopBar'
import ServerHealth from './components/ServerHealth'
import Tickets from './components/Tickets'
import Customers from './components/Customers'
import Team from './components/Team'
import Repos from './components/Repos'

export type View = 'board' | 'servers' | 'customers' | 'tickets' | 'team' | 'repos'

export default function App() {
  const [view, setView] = useState<View>('board')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [activityOpen, setActivityOpen] = useState(true)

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
            {view === 'board' && <Board />}
            {view === 'servers' && <ServerHealth />}
            {view === 'customers' && <Customers />}
            {view === 'tickets' && <Tickets />}
            {view === 'team' && <Team />}
            {view === 'repos' && <Repos />}
          </main>
          <ActivityFeed
            open={activityOpen}
            setOpen={setActivityOpen}
          />
        </div>
      </div>
    </div>
  )
}
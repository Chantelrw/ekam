import { useState, useEffect } from 'react'
import { type View } from '../App'
import axios from 'axios'

const TITLES: Record<View, string> = {
  board:     'Task Board',
  servers:   'Server Health',
  customers: 'Customers',
  tickets:   'Support Tickets',
  team:      'Team',
  repos:     'Repositories',
  profile:   'Profile',
}

interface Stats {
  tasks: { status: string; _count: number }[]
  tickets: { status: string; _count: number }[]
  servers: { status: string; _count: number }[]
  customers: number
}

export default function TopBar({
  view,
  activityOpen,
  onToggleActivity,
}: {
  view: View
  sidebarOpen: boolean
  activityOpen: boolean
  onToggleActivity: () => void
}) {
  const [stats, setStats] = useState<Stats | null>(null)
  const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

  useEffect(() => {
    const fetch = async () => {
      try {
        const { data } = await axios.get('http://localhost:3001/api/stats')
        setStats(data)
      } catch (err) {
        console.error(err)
      }
    }
    fetch()
    const id = setInterval(fetch, 5000)
    return () => clearInterval(id)
  }, [])

  const taskDone    = stats?.tasks.find(t => t.status === 'DONE')?._count ?? 0
  const taskTotal   = stats?.tasks.reduce((a, b) => a + b._count, 0) ?? 0
  const openTickets = stats?.tickets.filter(t => ['OPEN','IN_PROGRESS','ESCALATED'].includes(t.status)).reduce((a, b) => a + b._count, 0) ?? 0
  const serversDown = stats?.servers.find(s => s.status === 'DOWN')?._count ?? 0

  return (
    <header style={{
      background: 'var(--bg-surface)',
      borderBottom: '1px solid var(--border-subtle)',
      flexShrink: 0,
    }}>
      {/* Main bar */}
      <div style={{
        height: 52,
        display: 'flex',
        alignItems: 'center',
        padding: '0 24px',
        gap: 16,
      }}>
        <h1 style={{
          fontSize: 15,
          fontWeight: 600,
          color: 'var(--text-primary)',
          letterSpacing: '-0.01em',
        }}>
          {TITLES[view]}
        </h1>

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 12 }}>
          {/* Linq badge */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 6,
            padding: '4px 10px',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--border-subtle)',
            fontSize: 11, color: 'var(--text-muted)',
            fontFamily: 'var(--font-mono)', letterSpacing: '0.06em',
          }}>
            <span style={{
              width: 5, height: 5, borderRadius: '50%',
              background: 'var(--green-bright)',
              boxShadow: '0 0 6px var(--green-bright)',
            }} />
            LINQ API
          </div>

          <div style={{
            fontSize: 12, color: 'var(--text-muted)',
            fontFamily: 'var(--font-mono)',
          }}>
            {now}
          </div>

          {/* Activity toggle */}
          <button
            onClick={onToggleActivity}
            title={activityOpen ? 'Hide activity' : 'Show activity'}
            style={{
              background: 'none',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-sm)',
              color: activityOpen ? 'var(--green-bright)' : 'var(--text-muted)',
              cursor: 'pointer',
              padding: '4px 8px',
              fontSize: 11,
              fontFamily: 'var(--font-mono)',
              letterSpacing: '0.06em',
              transition: 'all 0.15s',
            }}
            onMouseEnter={e => {
              (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border-strong)'
            }}
            onMouseLeave={e => {
              (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border-subtle)'
            }}
          >
            {activityOpen ? 'HIDE LOG' : 'SHOW LOG'}
          </button>
        </div>
      </div>

      {/* Stats strip */}
      {stats && (
        <div style={{
          height: 32,
          display: 'flex',
          alignItems: 'center',
          padding: '0 24px',
          gap: 24,
          borderTop: '1px solid var(--border-subtle)',
          background: 'var(--bg-base)',
        }}>
          {[
            {
              label: 'tasks done',
              value: `${taskDone}/${taskTotal}`,
              color: taskDone === taskTotal && taskTotal > 0
                ? 'var(--green-bright)'
                : 'var(--text-secondary)',
            },
            {
              label: 'open tickets',
              value: openTickets,
              color: openTickets > 0 ? 'var(--status-wip)' : 'var(--text-secondary)',
            },
            {
              label: 'servers down',
              value: serversDown,
              color: serversDown > 0 ? '#ff6b6b' : 'var(--green-bright)',
            },
            {
              label: 'customers',
              value: stats.customers,
              color: 'var(--text-secondary)',
            },
          ].map(stat => (
            <div key={stat.label} style={{
              display: 'flex', alignItems: 'center', gap: 6,
              fontSize: 11, fontFamily: 'var(--font-mono)',
            }}>
              <span style={{ color: stat.color, fontWeight: 600 }}>
                {stat.value}
              </span>
              <span style={{ color: 'var(--text-muted)' }}>
                {stat.label}
              </span>
            </div>
          ))}

          {/* Servers down alert */}
          {serversDown > 0 && (
            <div style={{
              marginLeft: 'auto',
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '2px 10px',
              borderRadius: 'var(--radius-sm)',
              background: '#ff6b6b18',
              border: '1px solid #ff6b6b44',
              fontSize: 10, fontFamily: 'var(--font-mono)',
              color: '#ff6b6b',
              letterSpacing: '0.06em',
              animation: 'pulse 2s infinite',
            }}>
              ⚠ {serversDown} SERVER{serversDown > 1 ? 'S' : ''} DOWN
            </div>
          )}
        </div>
      )}
    </header>
  )
}
import { useState, useEffect } from 'react'
import axios from 'axios'

interface Activity {
  id: number
  action: string
  actor?: { name: string } | null
  detail?: string | null
  createdAt: string
}

const ACTION_COLOR: Record<string, string> = {
  CREATED:        'var(--green-bright)',
  STATUS_CHANGED: 'var(--purple-bright)',
  ASSIGNED:       'var(--status-wip)',
  DELETED:        '#ff6b6b',
}

function timeAgo(dateStr: string): string {
  const diff = (Date.now() - new Date(dateStr).getTime()) / 1000
  if (diff < 60)    return `${Math.floor(diff)}s`
  if (diff < 3600)  return `${Math.floor(diff / 60)}m`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`
  return `${Math.floor(diff / 86400)}d`
}

export default function ActivityFeed({
  open,
  setOpen,
}: {
  open: boolean
  setOpen: (o: boolean) => void
}) {
  const [activity, setActivity] = useState<Activity[]>([])

  useEffect(() => {
    const fetch = async () => {
      try {
        const { data } = await axios.get('http://localhost:3001/api/activity')
        setActivity(data)
      } catch (err) {
        console.error('Failed to fetch activity:', err)
      }
    }
    fetch()
    const interval = setInterval(fetch, 5000)
    return () => clearInterval(interval)
  }, [])

  return (
    <aside style={{
      width: open ? 260 : 0,
      background: 'var(--bg-surface)',
      borderLeft: open ? '1px solid var(--border-subtle)' : 'none',
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
      flexShrink: 0,
      transition: 'width 0.25s ease',
      position: 'relative',
    }}>
      {open && (
        <>
          {/* Header */}
          <div style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--border-subtle)',
            fontFamily: 'var(--font-mono)',
            fontSize: 11,
            letterSpacing: '0.1em',
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexShrink: 0,
          }}>
            ACTIVITY
            <span style={{
              fontSize: 10,
              color: 'var(--text-muted)',
            }}>
              {activity.length} events
            </span>
          </div>

          {/* Feed with fade */}
          <div style={{
            flex: 1,
            overflowY: 'auto',
            position: 'relative',
          }}>
            {activity.length === 0 ? (
              <div style={{
                padding: '20px',
                color: 'var(--text-muted)',
                fontSize: 12,
                fontFamily: 'var(--font-mono)',
              }}>
                no activity yet
              </div>
            ) : (
              activity.map((item, index) => (
                <div
                  key={item.id}
                  className="animate-fade-in"
                  style={{
                    padding: '10px 20px',
                    borderBottom: '1px solid var(--border-subtle)',
                    display: 'flex',
                    gap: 10,
                    alignItems: 'flex-start',
                    // Fade out items near the bottom
                    opacity: index > activity.length - 4
                      ? 1 - ((index - (activity.length - 4)) * 0.28)
                      : 1,
                  }}
                >
                <span
                    title={item.action.toLowerCase().replace(/_/g, ' ')}
                    style={{
                        color: ACTION_COLOR[item.action] ?? 'var(--text-muted)',
                        fontSize: 14,
                        lineHeight: 1,
                        paddingTop: 2,
                        flexShrink: 0,
                        cursor: 'default',
                    }}
                >
                    ●
                </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      <span style={{ color: ACTION_COLOR[item.action] ?? 'var(--text-muted)' }}>
                        {item.actor?.name ?? 'system'}
                      </span>
                      {' '}{item.action.toLowerCase().replace('_', ' ')}
                    </div>
                    {item.detail && (
                      <div style={{
                        fontSize: 11,
                        color: 'var(--text-muted)',
                        marginTop: 2,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}>
                        {item.detail}
                      </div>
                    )}
                  </div>
                  <span style={{
                    fontSize: 10,
                    color: 'var(--text-muted)',
                    fontFamily: 'var(--font-mono)',
                    flexShrink: 0,
                  }}>
                    {timeAgo(item.createdAt)}
                  </span>
                </div>
              ))
            )}

            {/* Gradient fade at bottom */}
            <div style={{
              position: 'sticky',
              bottom: 0,
              left: 0,
              right: 0,
              height: 60,
              background: 'linear-gradient(to bottom, transparent, var(--bg-surface))',
              pointerEvents: 'none',
            }} />
          </div>
        </>
      )}
    </aside>
  )
}
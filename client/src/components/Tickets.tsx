import { useState, useEffect } from 'react'
import axios from 'axios'

interface TicketMessage {
  id: number
  body: string
  fromPhone: string
  isUser: boolean
  createdAt: string
}

interface Ticket {
  id: number
  title: string
  description: string
  status: string
  priority: string
  createdAt: string
  assignee: { name: string } | null
  createdBy: { name: string }
  messages: TicketMessage[]
}

const PRIORITY_COLOR: Record<string, string> = {
  LOW:      'var(--status-todo)',
  MEDIUM:   'var(--status-wip)',
  HIGH:     '#ff9944',
  CRITICAL: '#ff6b6b',
}

const STATUS_COLOR: Record<string, string> = {
  OPEN:        'var(--status-todo)',
  IN_PROGRESS: 'var(--status-wip)',
  ESCALATED:   '#ff6b6b',
  RESOLVED:    'var(--green-bright)',
  CLOSED:      'var(--text-muted)',
}

function timeAgo(dateStr: string): string {
  const diff = (Date.now() - new Date(dateStr).getTime()) / 1000
  if (diff < 60)    return `${Math.floor(diff)}s ago`
  if (diff < 3600)  return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return `${Math.floor(diff / 86400)}d ago`
}

export default function Tickets() {
  const [tickets, setTickets]     = useState<Ticket[]>([])
  const [loading, setLoading]     = useState(true)
  const [filter, setFilter]       = useState<string>('all')
  const [expandedId, setExpandedId] = useState<number | null>(null)

  useEffect(() => {
    const fetch = async () => {
      try {
        const { data } = await axios.get('http://localhost:3001/api/tickets')
        setTickets(data)
      } catch (err) {
        console.error(err)
      } finally {
        setLoading(false)
      }
    }
    fetch()
    const id = setInterval(fetch, 5000)
    return () => clearInterval(id)
  }, [])

  const filtered = filter === 'all'
    ? tickets
    : tickets.filter(t => t.status === filter)

  if (loading) return (
    <div style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 13 }}>
      loading...
    </div>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* Filter tabs */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {['all', 'OPEN', 'IN_PROGRESS', 'ESCALATED', 'RESOLVED'].map(f => {
          const count = f === 'all'
            ? tickets.length
            : tickets.filter(t => t.status === f).length
          const color = f === 'all' ? 'var(--text-secondary)' : STATUS_COLOR[f]
          return (
            <button key={f} onClick={() => setFilter(f)} style={{
              background: filter === f ? `${color}18` : 'none',
              border: `1px solid ${filter === f ? color : 'var(--border-subtle)'}`,
              borderRadius: 'var(--radius-sm)',
              color: filter === f ? color : 'var(--text-muted)',
              fontFamily: 'var(--font-mono)',
              fontSize: 10, letterSpacing: '0.08em',
              padding: '5px 12px', cursor: 'pointer',
              transition: 'all 0.15s',
            }}>
              {f.replace('_', ' ')} {count}
            </button>
          )
        })}
      </div>

      {/* Ticket list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {filtered.length === 0 && (
          <div style={{
            textAlign: 'center', padding: '48px 24px',
            color: 'var(--text-muted)', fontSize: 13,
            fontFamily: 'var(--font-mono)',
            border: '1px dashed var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
          }}>
            no tickets
          </div>
        )}

        {filtered.map(ticket => (
          <div
            key={ticket.id}
            onClick={() => setExpandedId(expandedId === ticket.id ? null : ticket.id)}
            style={{
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              borderLeft: `3px solid ${PRIORITY_COLOR[ticket.priority]}`,
              borderRadius: 'var(--radius-md)',
              overflow: 'hidden',
              cursor: 'pointer',
              transition: 'border-color 0.15s',
            }}
            onMouseEnter={e => (e.currentTarget as HTMLDivElement).style.borderColor = PRIORITY_COLOR[ticket.priority]}
            onMouseLeave={e => (e.currentTarget as HTMLDivElement).style.borderColor = 'var(--border-subtle)'}
          >
            {/* Header row */}
            <div style={{
              padding: '14px 18px',
              display: 'flex', alignItems: 'center', gap: 16,
            }}>
              {/* ID */}
              <span style={{
                fontFamily: 'var(--font-mono)', fontSize: 11,
                color: 'var(--text-muted)', flexShrink: 0,
              }}>
                #{ticket.id}
              </span>

              {/* Title + description preview */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-primary)', marginBottom: 2 }}>
                  {ticket.title}
                </div>
                {expandedId !== ticket.id && (
                  <div style={{
                    fontSize: 11, color: 'var(--text-muted)',
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  }}>
                    {ticket.description}
                  </div>
                )}
              </div>

              {/* Priority badge */}
              <div style={{
                padding: '3px 8px', borderRadius: 'var(--radius-sm)',
                background: `${PRIORITY_COLOR[ticket.priority]}18`,
                border: `1px solid ${PRIORITY_COLOR[ticket.priority]}44`,
                fontSize: 10, fontFamily: 'var(--font-mono)',
                color: PRIORITY_COLOR[ticket.priority],
                letterSpacing: '0.06em', flexShrink: 0,
              }}>
                {ticket.priority}
              </div>

              {/* Status badge */}
              <div style={{
                padding: '3px 8px', borderRadius: 'var(--radius-sm)',
                background: `${STATUS_COLOR[ticket.status]}18`,
                border: `1px solid ${STATUS_COLOR[ticket.status]}44`,
                fontSize: 10, fontFamily: 'var(--font-mono)',
                color: STATUS_COLOR[ticket.status],
                letterSpacing: '0.06em', flexShrink: 0,
              }}>
                {ticket.status.replace('_', ' ')}
              </div>

              {/* Assignee */}
              {ticket.assignee ? (
                <div style={{
                  width: 26, height: 26, borderRadius: '50%',
                  background: 'var(--purple-dim)',
                  border: '1px solid var(--purple-mid)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 10, color: 'var(--purple-bright)', fontWeight: 600,
                  flexShrink: 0,
                }}>
                  {ticket.assignee.name[0].toUpperCase()}
                </div>
              ) : (
                <span style={{ fontSize: 11, color: 'var(--text-muted)', flexShrink: 0 }}>
                  unassigned
                </span>
              )}

              {/* Time */}
              <span style={{
                fontSize: 10, color: 'var(--text-muted)',
                fontFamily: 'var(--font-mono)', flexShrink: 0,
              }}>
                {timeAgo(ticket.createdAt)}
              </span>

              {/* Chevron */}
              <div style={{
                fontSize: 12, color: 'var(--text-muted)',
                transition: 'transform 0.2s',
                transform: expandedId === ticket.id ? 'rotate(180deg)' : 'rotate(0deg)',
                flexShrink: 0,
              }}>
                ▾
              </div>
            </div>

            {/* Expanded detail */}
            {expandedId === ticket.id && (
              <div style={{
                borderTop: '1px solid var(--border-subtle)',
                padding: '16px 18px',
                background: 'var(--bg-surface)',
                display: 'flex', flexDirection: 'column', gap: 16,
              }}>
                {/* Description */}
                <div>
                  <div style={{
                    fontSize: 10, fontFamily: 'var(--font-mono)',
                    letterSpacing: '0.08em', color: 'var(--text-muted)',
                    marginBottom: 6, textTransform: 'uppercase',
                  }}>
                    Description
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                    {ticket.description}
                  </div>
                </div>

                {/* Meta */}
                <div style={{ display: 'flex', gap: 32, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{
                      fontSize: 10, fontFamily: 'var(--font-mono)',
                      letterSpacing: '0.08em', color: 'var(--text-muted)',
                      marginBottom: 4, textTransform: 'uppercase',
                    }}>
                      Created by
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {ticket.createdBy?.name ?? '—'}
                    </div>
                  </div>

                  <div>
                    <div style={{
                      fontSize: 10, fontFamily: 'var(--font-mono)',
                      letterSpacing: '0.08em', color: 'var(--text-muted)',
                      marginBottom: 4, textTransform: 'uppercase',
                    }}>
                      Assignee
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {ticket.assignee?.name ?? 'Unassigned'}
                    </div>
                  </div>

                  <div>
                    <div style={{
                      fontSize: 10, fontFamily: 'var(--font-mono)',
                      letterSpacing: '0.08em', color: 'var(--text-muted)',
                      marginBottom: 4, textTransform: 'uppercase',
                    }}>
                      Created
                    </div>
                    <div style={{
                      fontSize: 12, color: 'var(--text-secondary)',
                      fontFamily: 'var(--font-mono)',
                    }}>
                      {new Date(ticket.createdAt).toLocaleString()}
                    </div>
                  </div>

                  <div>
                    <div style={{
                      fontSize: 10, fontFamily: 'var(--font-mono)',
                      letterSpacing: '0.08em', color: 'var(--text-muted)',
                      marginBottom: 4, textTransform: 'uppercase',
                    }}>
                      Priority
                    </div>
                    <div style={{
                      fontSize: 12,
                      color: PRIORITY_COLOR[ticket.priority],
                      fontFamily: 'var(--font-mono)',
                    }}>
                      {ticket.priority}
                    </div>
                  </div>
                </div>
                {/* Messages / Notes */}
                {ticket.messages.length > 0 && (
                  <div>
                    <div style={{
                      fontSize: 10, fontFamily: 'var(--font-mono)',
                      letterSpacing: '0.08em', color: 'var(--text-muted)',
                      marginBottom: 10, textTransform: 'uppercase',
                    }}>
                      Notes & Messages
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {ticket.messages.map(msg => (
                        <div key={msg.id} style={{
                          background: msg.isUser ? 'var(--bg-overlay)' : 'var(--bg-mid)',
                          border: `1px solid ${msg.isUser ? 'var(--border-subtle)' : '#00d4ff'}`,
                          borderRadius: 8,
                          padding: '10px 14px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                        }}>
                          <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}>
                            <span style={{
                              fontSize: 10, fontFamily: 'var(--font-mono)',
                              color: msg.isUser ? 'var(--text-muted)' : '#00d4ff',
                              letterSpacing: '0.06em',
                            }}>
                              {msg.fromPhone}
                            </span>
                            <span style={{
                              fontSize: 10, color: 'var(--text-muted)',
                              fontFamily: 'var(--font-mono)',
                            }}>
                              {timeAgo(msg.createdAt)}
                            </span>
                          </div>
                          <div style={{
                            fontSize: 13, color: 'var(--text-secondary)',
                            lineHeight: 1.5,
                          }}>
                            {msg.body}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
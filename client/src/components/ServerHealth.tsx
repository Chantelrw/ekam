import { useState, useEffect } from 'react'
import axios from 'axios'

interface Server {
  id: number
  name: string
  host: string
  env: string
  status: string
  uptimePercent: number | null
  lastCheckedAt: string | null
  assignee: { name: string } | null
  incidents: any[]
}

const STATUS_COLOR: Record<string, string> = {
  ACTIVE:      'var(--green-bright)',
  DOWN:        '#ff6b6b',
  MAINTENANCE: 'var(--status-wip)',
  UNKNOWN:     'var(--text-muted)',
}

const ENV_COLOR: Record<string, string> = {
  PROD:    'var(--purple-bright)',
  STAGING: 'var(--status-wip)',
  DEV:     'var(--status-todo)',
}

function timeAgo(dateStr: string): string {
  const diff = (Date.now() - new Date(dateStr).getTime()) / 1000
  if (diff < 60)    return `${Math.floor(diff)}s ago`
  if (diff < 3600)  return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return `${Math.floor(diff / 86400)}d ago`
}

export default function ServerHealth() {
  const [servers, setServers] = useState<Server[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetch = async () => {
      try {
        const { data } = await axios.get('http://localhost:3001/api/servers')
        setServers(data)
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

  if (loading) return (
    <div style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 13 }}>
      loading...
    </div>
  )

  const prod    = servers.filter(s => s.env === 'PROD')
  const staging = servers.filter(s => s.env === 'STAGING')
  const dev     = servers.filter(s => s.env === 'DEV')

  const groups = [
    { label: 'Production',  servers: prod,    color: ENV_COLOR.PROD },
    { label: 'Staging',     servers: staging, color: ENV_COLOR.STAGING },
    { label: 'Development', servers: dev,     color: ENV_COLOR.DEV },
  ].filter(g => g.servers.length > 0)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>

      {/* Stats row */}
      <div style={{ display: 'flex', gap: 12 }}>
        {[
          { label: 'Total',       value: servers.length,                                    color: 'var(--text-primary)' },
          { label: 'Active',      value: servers.filter(s => s.status === 'ACTIVE').length, color: 'var(--green-bright)' },
          { label: 'Down',        value: servers.filter(s => s.status === 'DOWN').length,   color: '#ff6b6b' },
          { label: 'Maintenance', value: servers.filter(s => s.status === 'MAINTENANCE').length, color: 'var(--status-wip)' },
        ].map(stat => (
          <div key={stat.label} style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            padding: '12px 20px',
            flex: 1,
          }}>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', letterSpacing: '0.08em', marginBottom: 6 }}>
              {stat.label.toUpperCase()}
            </div>
            <div style={{ fontSize: 28, fontWeight: 600, color: stat.color, fontFamily: 'var(--font-sans)', lineHeight: 1 }}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {/* Server groups */}
      {groups.map(group => (
        <div key={group.label}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8,
            marginBottom: 12,
          }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: group.color, boxShadow: `0 0 8px ${group.color}` }} />
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.1em', color: group.color }}>
              {group.label.toUpperCase()}
            </span>
            <span style={{
              background: `${group.color}22`,
              color: group.color,
              border: `1px solid ${group.color}44`,
              borderRadius: 4, padding: '1px 8px',
              fontSize: 11, fontFamily: 'var(--font-mono)',
            }}>
              {group.servers.length}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {group.servers.map(server => (
              <div key={server.id} style={{
                background: 'var(--bg-elevated)',
                border: `1px solid var(--border-subtle)`,
                borderLeft: `3px solid ${STATUS_COLOR[server.status]}`,
                borderRadius: 'var(--radius-md)',
                padding: '14px 18px',
                display: 'flex',
                alignItems: 'center',
                gap: 16,
                transition: 'border-color 0.15s',
              }}
              onMouseEnter={e => (e.currentTarget as HTMLDivElement).style.borderColor = STATUS_COLOR[server.status]}
              onMouseLeave={e => (e.currentTarget as HTMLDivElement).style.borderColor = 'var(--border-subtle)'}
              >
                {/* Status dot */}
                <div style={{
                  width: 10, height: 10, borderRadius: '50%',
                  background: STATUS_COLOR[server.status],
                  boxShadow: `0 0 8px ${STATUS_COLOR[server.status]}`,
                  flexShrink: 0,
                  animation: server.status === 'ACTIVE' ? 'pulse 3s infinite' : 'none',
                }} />

                {/* Name + host */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-primary)', marginBottom: 3 }}>
                    {server.name}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                    {server.host}
                  </div>
                </div>

                {/* Uptime */}
                <div style={{ textAlign: 'center', flexShrink: 0 }}>
                  <div style={{ fontSize: 18, fontWeight: 600, color: 'var(--green-bright)', fontFamily: 'var(--font-mono)' }}>
                    {server.uptimePercent !== null ? `${server.uptimePercent}%` : '—'}
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>uptime</div>
                </div>

                {/* Assignee */}
                <div style={{ flexShrink: 0 }}>
                  {server.assignee ? (
                    <div style={{
                      width: 28, height: 28, borderRadius: '50%',
                      background: 'var(--purple-dim)',
                      border: '1px solid var(--purple-mid)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 11, color: 'var(--purple-bright)', fontWeight: 600,
                    }}>
                      {server.assignee.name[0].toUpperCase()}
                    </div>
                  ) : (
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>unassigned</div>
                  )}
                </div>

                {/* Status badge */}
                <div style={{
                  padding: '4px 10px',
                  borderRadius: 'var(--radius-sm)',
                  background: `${STATUS_COLOR[server.status]}18`,
                  border: `1px solid ${STATUS_COLOR[server.status]}44`,
                  fontSize: 10,
                  fontFamily: 'var(--font-mono)',
                  color: STATUS_COLOR[server.status],
                  letterSpacing: '0.06em',
                  flexShrink: 0,
                }}>
                  {server.status}
                </div>

                {/* Active incident warning */}
                {server.incidents.length > 0 && (
                  <div style={{
                    padding: '4px 10px',
                    borderRadius: 'var(--radius-sm)',
                    background: '#ff6b6b18',
                    border: '1px solid #ff6b6b44',
                    fontSize: 10,
                    fontFamily: 'var(--font-mono)',
                    color: '#ff6b6b',
                    flexShrink: 0,
                  }}>
                    INCIDENT
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}

      {servers.length === 0 && (
        <div style={{
          textAlign: 'center', padding: '48px 24px',
          color: 'var(--text-muted)', fontSize: 13,
          fontFamily: 'var(--font-mono)',
          border: '1px dashed var(--border)',
          borderRadius: 'var(--radius-lg)',
        }}>
          no servers registered yet
        </div>
      )}
    </div>
  )
}
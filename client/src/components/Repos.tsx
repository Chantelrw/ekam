import { useState, useEffect } from 'react'
import axios from 'axios'

interface Repo {
  id: number
  provider: string
  repoFullName: string
  branchFilter: string[]
  eventTypes: string[]
  isActive: boolean
  createdAt: string
  connectedBy: { name: string; team: string | null }
}

function timeAgo(dateStr: string): string {
  const diff = (Date.now() - new Date(dateStr).getTime()) / 1000
  if (diff < 60)    return `${Math.floor(diff)}s ago`
  if (diff < 3600)  return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return `${Math.floor(diff / 86400)}d ago`
}

export default function Repos() {
  const [repos, setRepos] = useState<Repo[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetch = async () => {
      try {
        const { data } = await axios.get('http://localhost:3001/api/repos')
        setRepos(data)
      } catch (err) {
        console.error(err)
      } finally {
        setLoading(false)
      }
    }
    fetch()
    const id = setInterval(fetch, 10000)
    return () => clearInterval(id)
  }, [])

  if (loading) return (
    <div style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 13 }}>
      loading...
    </div>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

      {/* Stats */}
      <div style={{ display: 'flex', gap: 12 }}>
        {[
          { label: 'Connected',  value: repos.length,                                          color: 'var(--text-primary)' },
          { label: 'GitHub',     value: repos.filter(r => r.provider === 'GITHUB').length,     color: 'var(--green-bright)' },
          { label: 'GitLab',     value: repos.filter(r => r.provider === 'GITLAB').length,     color: 'var(--status-wip)' },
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
            <div style={{ fontSize: 28, fontWeight: 600, color: stat.color, lineHeight: 1 }}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {/* Repo list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {repos.length === 0 && (
          <div style={{
            textAlign: 'center', padding: '48px 24px',
            color: 'var(--text-muted)', fontSize: 13,
            fontFamily: 'var(--font-mono)',
            border: '1px dashed var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
          }}>
            no repos connected — text ekam "connect my github repo" to get started
          </div>
        )}

        {repos.map(repo => (
          <div key={repo.id} style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderLeft: `3px solid ${repo.provider === 'GITHUB' ? 'var(--green-bright)' : 'var(--status-wip)'}`,
            borderRadius: 'var(--radius-md)',
            padding: '16px 18px',
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            transition: 'border-color 0.15s',
          }}
          onMouseEnter={e => (e.currentTarget as HTMLDivElement).style.borderColor = repo.provider === 'GITHUB' ? 'var(--green-bright)' : 'var(--status-wip)'}
          onMouseLeave={e => (e.currentTarget as HTMLDivElement).style.borderColor = 'var(--border-subtle)'}
          >
            {/* Provider icon */}
            <div style={{
              width: 32, height: 32, borderRadius: 8,
              background: repo.provider === 'GITHUB' ? '#00e67618' : '#f5a62318',
              border: `1px solid ${repo.provider === 'GITHUB' ? '#00e67644' : '#f5a62344'}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 14, flexShrink: 0,
            }}>
              {repo.provider === 'GITHUB' ? '⬡' : '🦊'}
            </div>

            {/* Repo name + details */}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{
                fontSize: 14, fontWeight: 500,
                color: 'var(--text-primary)',
                fontFamily: 'var(--font-mono)',
                marginBottom: 6,
              }}>
                {repo.repoFullName}
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {(repo.branchFilter as string[]).map(b => (
                  <span key={b} style={{
                    background: 'var(--bg-overlay)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 4, padding: '2px 8px',
                    fontSize: 10, fontFamily: 'var(--font-mono)',
                    color: 'var(--text-muted)',
                  }}>
                    {b}
                  </span>
                ))}
                {(repo.eventTypes as string[]).map(e => (
                  <span key={e} style={{
                    background: 'var(--cyan-dim)',
                    border: '1px solid var(--cyan-mid)',
                    borderRadius: 4, padding: '2px 8px',
                    fontSize: 10, fontFamily: 'var(--font-mono)',
                    color: 'var(--cyan-bright)',
                  }}>
                    {e}
                  </span>
                ))}
              </div>
            </div>

            {/* Connected by */}
            <div style={{ flexShrink: 0, textAlign: 'right' }}>
              <div style={{
                width: 28, height: 28, borderRadius: '50%',
                background: 'var(--purple-dim)',
                border: '1px solid var(--purple-mid)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 11, color: 'var(--purple-bright)', fontWeight: 600,
                marginLeft: 'auto', marginBottom: 4,
              }}>
                {repo.connectedBy.name[0].toUpperCase()}
              </div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                {timeAgo(repo.createdAt)}
              </div>
            </div>

            {/* Provider badge */}
            <div style={{
              padding: '4px 10px',
              borderRadius: 'var(--radius-sm)',
              background: repo.provider === 'GITHUB' ? '#00e67618' : '#f5a62318',
              border: `1px solid ${repo.provider === 'GITHUB' ? '#00e67644' : '#f5a62344'}`,
              fontSize: 10, fontFamily: 'var(--font-mono)',
              color: repo.provider === 'GITHUB' ? 'var(--green-bright)' : '#f5a623',
              letterSpacing: '0.06em', flexShrink: 0,
            }}>
              {repo.provider}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
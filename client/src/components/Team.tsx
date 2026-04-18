import { useState, useEffect } from 'react'
import axios from 'axios'

interface Task {
  id: number
  title: string
  status: 'TODO' | 'WIP' | 'DONE'
  updatedAt: string
}

interface Activity {
  action: string
  detail: string | null
  createdAt: string
}

interface Member {
  id: string
  name: string
  phone: string
  role: string
  subRole: string | null
  team: string | null
  createdAt: string
  assignedTasks: Task[]
  activityLog: Activity[]
}

const ROLE_COLOR: Record<string, string> = {
  ADMIN:      '#ff6b6b',
  SUPER_HERO: '#ffd166',
  TEAM_LEAD:  'var(--purple-bright)',
  MEMBER:     'var(--text-secondary)',
}

const STATUS_COLOR: Record<string, string> = {
  TODO: 'var(--status-todo)',
  WIP:  'var(--status-wip)',
  DONE: 'var(--green-bright)',
}

function timeAgo(dateStr: string): string {
  const diff = (Date.now() - new Date(dateStr).getTime()) / 1000
  if (diff < 60)    return `${Math.floor(diff)}s ago`
  if (diff < 3600)  return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return `${Math.floor(diff / 86400)}d ago`
}

function TaskBar({ tasks }: { tasks: Task[] }) {
  if (!tasks.length) return (
    <span style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
      no tasks
    </span>
  )

  const done = tasks.filter(t => t.status === 'DONE').length
  const wip  = tasks.filter(t => t.status === 'WIP').length
  const todo = tasks.filter(t => t.status === 'TODO').length
  const total = tasks.length

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {/* Progress bar */}
      <div style={{
        height: 4,
        background: 'var(--bg-overlay)',
        borderRadius: 2,
        overflow: 'hidden',
        display: 'flex',
      }}>
        <div style={{ width: `${(done / total) * 100}%`, background: 'var(--green-bright)', transition: 'width 0.4s ease' }} />
        <div style={{ width: `${(wip  / total) * 100}%`, background: 'var(--status-wip)',   transition: 'width 0.4s ease' }} />
        <div style={{ width: `${(todo / total) * 100}%`, background: 'var(--status-todo)',  transition: 'width 0.4s ease' }} />
      </div>
      {/* Counts */}
      <div style={{ display: 'flex', gap: 10 }}>
        {[
          { label: 'done', count: done, color: 'var(--green-bright)' },
          { label: 'wip',  count: wip,  color: 'var(--status-wip)'   },
          { label: 'todo', count: todo, color: 'var(--status-todo)'  },
        ].map(s => (
          <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <div style={{ width: 6, height: 6, borderRadius: '50%', background: s.color, flexShrink: 0 }} />
            <span style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
              {s.count} {s.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function MemberCard({ member, expanded, onToggle }: {
  member: Member
  expanded: boolean
  onToggle: () => void
}) {
  const initials = member.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
  const roleColor = ROLE_COLOR[member.role] ?? 'var(--text-muted)'

  return (
    <div
      className="animate-fade-in"
      style={{
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border-subtle)',
        borderLeft: `3px solid ${roleColor}`,
        borderRadius: 'var(--radius-md)',
        overflow: 'hidden',
        transition: 'border-color 0.15s, box-shadow 0.15s',
      }}
      onMouseEnter={e => {
        const el = e.currentTarget as HTMLDivElement
        el.style.borderColor = roleColor
        el.style.boxShadow = `0 0 16px ${roleColor}18`
      }}
      onMouseLeave={e => {
        const el = e.currentTarget as HTMLDivElement
        el.style.borderColor = 'var(--border-subtle)'
        el.style.boxShadow = 'none'
      }}
    >
      {/* Card header */}
      <div
        onClick={onToggle}
        style={{
          padding: '14px 18px',
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          cursor: 'pointer',
        }}
      >
        {/* Avatar */}
        <div style={{
          width: 38, height: 38, borderRadius: '50%',
          background: `${roleColor}22`,
          border: `1.5px solid ${roleColor}66`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 13, fontWeight: 600, color: roleColor,
          flexShrink: 0,
          fontFamily: 'var(--font-sans)',
        }}>
          {initials}
        </div>

        {/* Name + role */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
            <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-primary)' }}>
              {member.name}
            </span>
            {member.subRole && (
              <span style={{
                fontSize: 9, fontFamily: 'var(--font-mono)',
                letterSpacing: '0.08em', color: roleColor,
                background: `${roleColor}18`,
                border: `1px solid ${roleColor}33`,
                borderRadius: 3, padding: '1px 6px',
              }}>
                {member.subRole}
              </span>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{
              fontSize: 10, fontFamily: 'var(--font-mono)',
              color: roleColor, letterSpacing: '0.06em',
            }}>
              {member.role.replace('_', ' ')}
            </span>
            {member.team && (
              <>
                <span style={{ color: 'var(--border-strong)', fontSize: 10 }}>·</span>
                <span style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                  {member.team}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Task progress */}
        <div style={{ width: 120, flexShrink: 0 }}>
          <TaskBar tasks={member.assignedTasks} />
        </div>

        {/* Last active */}
        <div style={{ flexShrink: 0, textAlign: 'right' }}>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
            {member.activityLog[0]
              ? timeAgo(member.activityLog[0].createdAt)
              : timeAgo(member.createdAt)
            }
          </div>
          <div style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 2 }}>
            {member.activityLog[0] ? 'last active' : 'joined'}
          </div>
        </div>

        {/* Expand chevron */}
        <div style={{
          fontSize: 12, color: 'var(--text-muted)',
          transition: 'transform 0.2s',
          transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
          flexShrink: 0,
        }}>
          ▾
        </div>
      </div>

      {/* Expanded detail */}
      {expanded && (
        <div style={{
          borderTop: '1px solid var(--border-subtle)',
          padding: '14px 18px',
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 20,
          background: 'var(--bg-surface)',
        }}>
          {/* Recent tasks */}
          <div>
            <div style={{
              fontSize: 10, fontFamily: 'var(--font-mono)',
              letterSpacing: '0.08em', color: 'var(--text-muted)',
              marginBottom: 10,
            }}>
              RECENT TASKS
            </div>
            {member.assignedTasks.length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>no tasks assigned</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {member.assignedTasks.map(task => (
                  <div key={task.id} style={{
                    display: 'flex', alignItems: 'center', gap: 8,
                  }}>
                    <div style={{
                      width: 6, height: 6, borderRadius: '50%',
                      background: STATUS_COLOR[task.status],
                      flexShrink: 0,
                    }} />
                    <span style={{
                      fontSize: 12, color: 'var(--text-secondary)',
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                      flex: 1,
                    }}>
                      {task.title}
                    </span>
                    <span style={{
                      fontSize: 10, color: 'var(--text-muted)',
                      fontFamily: 'var(--font-mono)', flexShrink: 0,
                    }}>
                      {timeAgo(task.updatedAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent activity */}
          <div>
            <div style={{
              fontSize: 10, fontFamily: 'var(--font-mono)',
              letterSpacing: '0.08em', color: 'var(--text-muted)',
              marginBottom: 10,
            }}>
              RECENT ACTIVITY
            </div>
            {member.activityLog.length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>no activity yet</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {member.activityLog.map((a, i) => (
                  <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                    <span style={{
                      fontSize: 10, color: 'var(--green-bright)',
                      paddingTop: 1, flexShrink: 0,
                    }}>●</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        {a.action.toLowerCase().replace('_', ' ')}
                      </span>
                      {a.detail && (
                        <div style={{
                          fontSize: 11, color: 'var(--text-muted)',
                          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        }}>
                          {a.detail}
                        </div>
                      )}
                    </div>
                    <span style={{
                      fontSize: 10, color: 'var(--text-muted)',
                      fontFamily: 'var(--font-mono)', flexShrink: 0,
                    }}>
                      {timeAgo(a.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default function Team() {
  const [members, setMembers] = useState<Member[]>([])
  const [loading, setLoading] = useState(true)
  const [teamFilter, setTeamFilter] = useState<string>('all')
  const [expandedId, setExpandedId] = useState<string | null>(null)

  useEffect(() => {
    const fetch = async () => {
      try {
        const { data } = await axios.get('http://localhost:3001/api/users')
        setMembers(data)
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

  const teams = ['all', ...Array.from(new Set(members.map(m => m.team).filter(Boolean) as string[]))]
  const filtered = teamFilter === 'all'
    ? members
    : members.filter(m => m.team === teamFilter)

  // Group by team
  const grouped = filtered.reduce<Record<string, Member[]>>((acc, m) => {
    const key = m.team ?? 'no team'
    if (!acc[key]) acc[key] = []
    acc[key].push(m)
    return acc
  }, {})

  if (loading) return (
    <div style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 13 }}>
      loading...
    </div>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

      {/* Stats row */}
      <div style={{ display: 'flex', gap: 12 }}>
        {[
          { label: 'Total',      value: members.length,                                        color: 'var(--text-primary)' },
          { label: 'Admins',     value: members.filter(m => m.role === 'ADMIN').length,        color: '#ff6b6b' },
          { label: 'Super hero', value: members.filter(m => m.role === 'SUPER_HERO').length,   color: '#ffd166' },
          { label: 'Team leads', value: members.filter(m => m.role === 'TEAM_LEAD').length,    color: 'var(--purple-bright)' },
          { label: 'Members',    value: members.filter(m => m.role === 'MEMBER').length,       color: 'var(--text-secondary)' },
        ].map(stat => (
          <div key={stat.label} style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            padding: '10px 16px',
            flex: 1,
          }}>
            <div style={{ fontSize: 9, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', letterSpacing: '0.08em', marginBottom: 4 }}>
              {stat.label.toUpperCase()}
            </div>
            <div style={{ fontSize: 24, fontWeight: 600, color: stat.color, lineHeight: 1 }}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {/* Team filter */}
      {teams.length > 1 && (
        <div style={{ display: 'flex', gap: 8 }}>
          {teams.map(t => (
            <button key={t} onClick={() => setTeamFilter(t)} style={{
              background: teamFilter === t ? 'var(--purple-dim)' : 'none',
              border: `1px solid ${teamFilter === t ? 'var(--purple-mid)' : 'var(--border-subtle)'}`,
              borderRadius: 'var(--radius-sm)',
              color: teamFilter === t ? 'var(--purple-bright)' : 'var(--text-muted)',
              fontFamily: 'var(--font-mono)',
              fontSize: 10, letterSpacing: '0.08em',
              padding: '5px 12px', cursor: 'pointer',
              transition: 'all 0.15s',
            }}>
              {t.toUpperCase()}
            </button>
          ))}
        </div>
      )}

      {/* Member groups */}
      {Object.entries(grouped).map(([team, teamMembers]) => (
        <div key={team}>
          {/* Team header */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8,
            marginBottom: 10,
          }}>
            <span style={{
              fontFamily: 'var(--font-mono)', fontSize: 10,
              letterSpacing: '0.1em', color: 'var(--purple-bright)',
              textTransform: 'uppercase',
            }}>
              {team}
            </span>
            <span style={{
              background: 'var(--purple-dim)',
              color: 'var(--purple-bright)',
              border: '1px solid var(--purple-mid)',
              borderRadius: 4, padding: '1px 8px',
              fontSize: 10, fontFamily: 'var(--font-mono)',
            }}>
              {teamMembers.length}
            </span>
            <div style={{ flex: 1, height: '1px', background: 'var(--border-subtle)' }} />
          </div>

          {/* Member cards */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {teamMembers.map(member => (
              <MemberCard
                key={member.id}
                member={member}
                expanded={expandedId === member.id}
                onToggle={() => setExpandedId(expandedId === member.id ? null : member.id)}
              />
            ))}
          </div>
        </div>
      ))}

      {members.length === 0 && (
        <div style={{
          textAlign: 'center', padding: '48px 24px',
          color: 'var(--text-muted)', fontSize: 13,
          fontFamily: 'var(--font-mono)',
          border: '1px dashed var(--border-subtle)',
          borderRadius: 'var(--radius-lg)',
        }}>
          no team members yet
        </div>
      )}
    </div>
  )
}
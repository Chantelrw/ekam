interface User {
  name: string
  role: string
  phone: string
}

const ROLE_COLOR: Record<string, string> = {
  ADMIN:      '#ff6b6b',
  SUPER_HERO: '#ffd166',
  TEAM_LEAD:  'var(--purple-bright)',
  MEMBER:     'var(--text-secondary)',
}

export default function Profile({ user }: { user: User }) {
  const roleColor = ROLE_COLOR[user.role] ?? 'var(--text-muted)'
  const initials  = user.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* Profile card */}
      <div style={{
        background: 'var(--bg-elevated)',
        border: `1px solid ${roleColor}44`,
        borderRadius: 'var(--radius-lg)',
        padding: '32px 28px',
        display: 'flex', alignItems: 'center', gap: 24,
      }}>
        {/* Avatar */}
        <div style={{
          width: 72, height: 72, borderRadius: '50%',
          background: `${roleColor}22`,
          border: `2px solid ${roleColor}66`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 26, fontWeight: 600, color: roleColor,
          flexShrink: 0,
        }}>
          {initials}
        </div>

        {/* Info */}
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 22, fontWeight: 500, color: 'var(--text-primary)', marginBottom: 6, letterSpacing: '-0.01em' }}>
            {user.name}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{
              fontSize: 11, fontFamily: 'var(--font-mono)',
              letterSpacing: '0.08em', color: roleColor,
              background: `${roleColor}18`,
              border: `1px solid ${roleColor}44`,
              borderRadius: 4, padding: '3px 10px',
            }}>
              {user.role.replace(/_/g, ' ')}
            </span>
            <span style={{ fontSize: 13, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
              {user.phone}
            </span>
          </div>
        </div>
      </div>

      {/* Details grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        {[
          { label: 'Name',         value: user.name },
          { label: 'Phone',        value: user.phone },
          { label: 'Role',         value: user.role.replace(/_/g, ' ') },
          { label: 'Access level', value: user.role === 'ADMIN' ? 'Full access' : user.role === 'SUPER_HERO' ? 'Cross-team' : user.role === 'TEAM_LEAD' ? 'Team level' : 'Standard' },
        ].map(item => (
          <div key={item.label} style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            padding: '16px 20px',
          }}>
            <div style={{
              fontSize: 10, color: 'var(--text-muted)',
              fontFamily: 'var(--font-mono)', letterSpacing: '0.08em',
              textTransform: 'uppercase' as const, marginBottom: 8,
            }}>
              {item.label}
            </div>
            <div style={{ fontSize: 14, color: 'var(--text-primary)', fontWeight: 500 }}>
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {/* Sign out */}
      <div style={{
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-md)',
        padding: '16px 20px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', marginBottom: 2 }}>Sign out</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>End your current session</div>
        </div>
        <button
          onClick={async () => {
            await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
            window.location.reload();
          }}
          style={{
            background: '#ff6b6b18', border: '1px solid #ff6b6b44',
            borderRadius: 'var(--radius-sm)', color: '#ff6b6b',
            fontFamily: 'var(--font-mono)', fontSize: 10,
            letterSpacing: '0.06em', padding: '7px 16px',
            cursor: 'pointer', transition: 'all 0.15s',
          }}
          onMouseEnter={e => (e.currentTarget as HTMLButtonElement).style.background = '#ff6b6b28'}
          onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.background = '#ff6b6b18'}
        >
          SIGN OUT
        </button>
      </div>

    </div>
  )
}
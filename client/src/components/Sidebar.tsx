import { type View } from '../App'

const NAV_ITEMS: { id: View; label: string; icon: string }[] = [
  { id: 'board',     label: 'Board',     icon: '▦' },
  { id: 'servers',   label: 'Servers',   icon: '⬡' },
  { id: 'customers', label: 'Customers', icon: '◈' },
  { id: 'tickets',   label: 'Tickets',   icon: '◎' },
  { id: 'repos',     label: 'Repos',     icon: '⬡' },
  { id: 'team',      label: 'Team',      icon: '◉' },
  { id: 'profile',   label: 'Profile',   icon: '꩜' },
]

export default function Sidebar({
  view,
  setView,
  open,
  setOpen,
}: {
  view: View
  setView: (v: View) => void
  open: boolean
  setOpen: (o: boolean) => void
}) {
  return (
    <aside style={{
      width: open ? 220 : 56,
      background: 'var(--bg-surface)',
      borderRight: '1px solid var(--border-subtle)',
      display: 'flex',
      flexDirection: 'column',
      padding: '20px 0',
      flexShrink: 0,
      transition: 'width 0.25s ease',
      overflow: 'hidden',
    }}>
      {/* Logo + toggle */}
      <div style={{
        padding: open ? '0 20px 28px' : '0 0 28px',
        borderBottom: '1px solid var(--border-subtle)',
        marginBottom: 16,
        display: 'flex',
        alignItems: 'center',
        justifyContent: open ? 'space-between' : 'center',
        gap: 8,
      }}>
        {open && (
          <div>
            <div style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 20,
              fontWeight: 600,
              letterSpacing: '0.08em',
              color: '#00d4ff',
              textShadow: '0 0 12px #00d4ff66',
            }}>
              EKAM
            </div>
            <div style={{
              fontSize: 11,
              color: 'var(--text-muted)',
              marginTop: 2,
              fontFamily: 'var(--font-mono)',
              letterSpacing: '0.08em',
            }}>
              OPS AGENT
            </div>
          </div>
        )}
        <button
          onClick={() => setOpen(!open)}
          title={open ? 'Collapse sidebar' : 'Expand sidebar'}
          style={{
            background: 'none',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-sm)',
            color: 'var(--text-muted)',
            cursor: 'pointer',
            padding: '4px 6px',
            fontSize: 12,
            lineHeight: 1,
            flexShrink: 0,
            transition: 'all 0.15s',
          }}
          onMouseEnter={e => {
            (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-primary)'
            ;(e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border-strong)'
          }}
          onMouseLeave={e => {
            (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-muted)'
            ;(e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border-subtle)'
          }}
        >
          {open ? '←' : '→'}
        </button>
      </div>

      {/* Nav */}
      <nav style={{
        flex: 1,
        padding: open ? '0 12px' : '0 8px',
      }}>
        {NAV_ITEMS.map(item => (
          <button
            key={item.id}
            onClick={() => setView(item.id)}
            title={!open ? item.label : undefined}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: open ? 10 : 0,
              justifyContent: open ? 'flex-start' : 'center',
              padding: open ? '10px 12px' : '10px 0',
              borderRadius: 'var(--radius-md)',
              border: 'none',
              background: view === item.id ? 'var(--bg-overlay)' : 'transparent',
              color: view === item.id ? 'var(--text-primary)' : 'var(--text-secondary)',
              fontSize: 14,
              fontFamily: 'var(--font-sans)',
              fontWeight: view === item.id ? 500 : 400,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
              marginBottom: 2,
              textAlign: 'left',
              overflow: 'hidden',
              whiteSpace: 'nowrap',
            }}
            onMouseEnter={e => {
              if (view !== item.id)
                (e.currentTarget as HTMLButtonElement).style.background = 'var(--bg-elevated)'
            }}
            onMouseLeave={e => {
              if (view !== item.id)
                (e.currentTarget as HTMLButtonElement).style.background = 'transparent'
            }}
          >
            {open && (
              <span style={{
                width: 3,
                height: 16,
                borderRadius: 2,
                background: view === item.id ? 'var(--green-bright)' : 'transparent',
                flexShrink: 0,
                transition: 'background 0.15s',
              }} />
            )}
            <span style={{ fontSize: open ? 13 : 16 }}>{item.icon}</span>
            {open && <span>{item.label}</span>}
            {open && view === item.id && (
              <span style={{
                marginLeft: 'auto',
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: 'var(--green-bright)',
                boxShadow: '0 0 8px var(--green-bright)',
                animation: 'pulse 2s infinite',
              }} />
            )}
          </button>
        ))}
      </nav>

      {/* Sign out */}
      <div style={{ padding: open ? '0 12px 8px' : '0 0 8px' }}>
        <button
          onClick={async () => {
            await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
            window.location.reload();
          }}
          title="Sign out"
          style={{
            width: '100%',
            background: 'none',
            border: '1px solid #ff6b6b44',
            borderRadius: 'var(--radius-sm)',
            color: '#ff6b6b88',
            fontFamily: 'var(--font-mono)',
            fontSize: 10,
            letterSpacing: '0.08em',
            padding: '6px 12px',
            cursor: 'pointer',
            transition: 'all 0.15s',
            textAlign: 'center' as const,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
          }}
          onMouseEnter={e => {
            const el = e.currentTarget as HTMLButtonElement
            el.style.borderColor = '#ff6b6b88'
            el.style.color = '#ff6b6b'
          }}
          onMouseLeave={e => {
            const el = e.currentTarget as HTMLButtonElement
            el.style.borderColor = '#ff6b6b44'
            el.style.color = '#ff6b6baa'
          }}
        >
          {open ? (
            <>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#ff6b6b66', flexShrink: 0 }} />
              SIGN OUT
            </>
          ) : '↩'}
        </button>
      </div>

      {/* Bottom status */}
      <div style={{
        padding: open ? '16px 20px 0' : '16px 0 0',
        borderTop: '1px solid var(--border-subtle)',
        marginTop: 16,
        display: 'flex',
        justifyContent: 'center',
      }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 12,
          color: 'var(--text-muted)',
          fontFamily: 'var(--font-mono)',
        }}>
          <span style={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            background: 'var(--green-bright)',
            boxShadow: '0 0 6px var(--green-bright)',
            flexShrink: 0,
          }} />
          {open && 'LIVE'}
        </div>
      </div>
    </aside>
  )
}
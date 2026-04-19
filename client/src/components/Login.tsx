import { useState } from 'react'

export default function Login({ onLogin }: { onLogin: (user: any) => void }) {
  const [phone, setPhone]     = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState('')

  async function handleLogin() {
    if (!phone) return
    setLoading(true)
    setError('')

    // Normalise to E.164 — handles +11111111111, +1(111)111-1111, 1111111111, (111)111-1111
    const digits = phone.replace(/\D/g, '')
    let normalised: string
    if (digits.length === 11 && digits.startsWith('1')) {
      normalised = '+' + digits
    } else if (digits.length === 10) {
      normalised = '+1' + digits
    } else {
      normalised = '+' + digits
    }

    try {
      const res  = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: normalised }),
        credentials: 'include',
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      onLogin(data.user)
    } catch (e: any) {
      setError(e.message)
      setLoading(false)
    }
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: '#060a0e',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
      fontFamily: "'Space Grotesk', sans-serif",
      position: 'relative',
    }}>
      {/* Google fonts */}
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@300;400;500;600&family=JetBrains+Mono:wght@400;500&display=swap" />

      {/* Grid */}
      <div style={{
        position: 'fixed', inset: 0,
        backgroundImage: 'linear-gradient(#1a2a38 1px, transparent 1px), linear-gradient(90deg, #1a2a38 1px, transparent 1px)',
        backgroundSize: '48px 48px',
        opacity: 0.3, pointerEvents: 'none', zIndex: 0,
      }} />

      <div style={{
        position: 'relative', zIndex: 1,
        background: '#0a1018',
        border: '1px solid #1a2a38',
        borderRadius: 16,
        padding: 40,
        width: '100%',
        maxWidth: 420,
        boxShadow: '0 0 60px #00d4ff08, 0 24px 48px #00000060',
      }}>
        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, marginBottom: 32 }}>
          <svg width="28" height="32" viewBox="0 0 28 32">
            <polygon points="14,1 27,31 1,31" fill="none" stroke="#00d4ff" strokeWidth="1.8"/>
            <polygon points="14,9 23,28 5,28" fill="none" stroke="#00d4ff" strokeWidth="0.6" opacity="0.25"/>
            <circle cx="14" cy="22" r="4" fill="#00d4ff"/>
            <circle cx="14" cy="22" r="1.8" fill="#080810"/>
            <circle cx="14" cy="1" r="1.8" fill="#00d4ff" opacity="0.85"/>
          </svg>
          <span style={{ fontSize: 22, fontWeight: 500, color: '#00d4ff', letterSpacing: '-0.02em' }}>
            EKAM
          </span>
        </div>

        {/* Header */}
        <div style={{ marginBottom: 28 }}>
          <h1 style={{ fontSize: 20, fontWeight: 500, color: '#e8f4f8', marginBottom: 6, letterSpacing: '-0.01em' }}>
            Sign in
          </h1>
          <p style={{ fontSize: 13, color: '#4a6a7a', lineHeight: 1.5 }}>
            Linq team members only — enter your registered phone number.
          </p>
        </div>

        {/* Security badge */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          background: '#00d4ff18', border: '1px solid #00d4ff44',
          borderRadius: 8, padding: '10px 14px', marginBottom: 28,
          fontSize: 12, color: '#00d4ff',
          fontFamily: "'JetBrains Mono', monospace", letterSpacing: '0.02em',
        }}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path d="M7 1L2 3v4c0 2.8 2.1 5.4 5 6 2.9-.6 5-3.2 5-6V3L7 1z" stroke="#00d4ff" strokeWidth="1.2" fill="none"/>
            <path d="M5 7l1.5 1.5L9 5.5" stroke="#00d4ff" strokeWidth="1.2" strokeLinecap="round"/>
          </svg>
          Access restricted to registered team members
        </div>

        {/* Input */}
        <div style={{ marginBottom: 20 }}>
          <label style={{
            display: 'block', fontSize: 11,
            fontFamily: "'JetBrains Mono', monospace",
            letterSpacing: '0.08em', color: '#4a6a7a',
            marginBottom: 8, textTransform: 'uppercase' as const,
          }}>
            Phone number
          </label>
          <input
            type="text"
            value={phone}
            onChange={e => setPhone(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleLogin()}
            placeholder="+1 (555) 000-0000"
            autoFocus
            style={{
              width: '100%',
              background: '#0e1620',
              border: '1px solid #1a2a38',
              borderRadius: 8, padding: '12px 14px',
              color: '#e8f4f8',
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 13, outline: 'none',
              transition: 'border-color 0.15s, box-shadow 0.15s',
            }}
            onFocus={e => {
              e.target.style.borderColor = '#00d4ff44'
              e.target.style.boxShadow   = '0 0 0 3px #00d4ff18'
            }}
            onBlur={e => {
              e.target.style.borderColor = '#1a2a38'
              e.target.style.boxShadow   = 'none'
            }}
          />
        </div>

        {/* Error */}
        {error && (
          <div style={{
            background: '#ff6b6b18', border: '1px solid #ff6b6b44',
            borderRadius: 8, padding: '10px 14px', marginBottom: 14,
            fontSize: 12, color: '#ff6b6b',
            fontFamily: "'JetBrains Mono', monospace",
          }}>
            {error}
          </div>
        )}

        {/* Button */}
        <button
          onClick={handleLogin}
          disabled={loading || !phone}
          style={{
            width: '100%', padding: 14,
            background: '#00d4ff', color: '#060a0e',
            border: 'none', borderRadius: 8,
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 14, fontWeight: 600,
            cursor: loading || !phone ? 'not-allowed' : 'pointer',
            opacity: loading || !phone ? 0.4 : 1,
            transition: 'opacity 0.15s',
            letterSpacing: '0.02em',
          }}
        >
          {loading ? 'Checking...' : 'Continue →'}
        </button>
      </div>
    </div>
  )
}
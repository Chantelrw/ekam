import { useState, useEffect } from 'react'
import axios from 'axios'

interface Stats {
  sandbox: number
  paying: number
  total: number
}

interface Customer {
  id: string
  name: string
  phone: string
  role: string
  isActive: boolean
  createdAt: string
}

function timeAgo(dateStr: string): string {
  const diff = (Date.now() - new Date(dateStr).getTime()) / 1000
  if (diff < 60)    return `${Math.floor(diff)}s ago`
  if (diff < 3600)  return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return `${Math.floor(diff / 86400)}d ago`
}

export default function Customers() {
  const [stats, setStats]       = useState<Stats>({ sandbox: 0, paying: 0, total: 0 })
  const [customers, setCustomers] = useState<Customer[]>([])
  const [loading, setLoading]   = useState(true)

  useEffect(() => {
    const fetch = async () => {
      try {
        const [statsRes, customersRes] = await Promise.all([
          axios.get('http://localhost:3001/api/customers/stats'),
          axios.get('http://localhost:3001/api/customers'),
        ])
        setStats(statsRes.data)
        setCustomers(customersRes.data)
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

  const paying  = customers.filter(c => c.role === 'CUSTOMER_PAYING')
  const sandbox = customers.filter(c => c.role === 'CUSTOMER_SANDBOX')

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

      {/* Stat cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
        {[
          { label: 'Total',   value: stats.total,   color: 'var(--text-primary)' },
          { label: 'Sandbox', value: stats.sandbox, color: 'var(--status-wip)' },
          { label: 'Paying',  value: stats.paying,  color: 'var(--green-bright)' },
        ].map(stat => (
          <div key={stat.label} style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            padding: '20px 24px',
          }}>
            <div style={{
              fontSize: 10, color: 'var(--text-muted)',
              fontFamily: 'var(--font-mono)', letterSpacing: '0.08em',
              marginBottom: 8, textTransform: 'uppercase',
            }}>
              {stat.label}
            </div>
            <div style={{
              fontSize: 48, fontWeight: 700,
              color: stat.color, lineHeight: 1,
            }}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {/* Conversion bar */}
      {stats.total > 0 && (
        <div style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-lg)',
          padding: '16px 20px',
        }}>
          <div style={{
            fontSize: 10, color: 'var(--text-muted)',
            fontFamily: 'var(--font-mono)', letterSpacing: '0.08em',
            marginBottom: 10, textTransform: 'uppercase',
          }}>
            Sandbox → Paying conversion
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{
              flex: 1, height: 6,
              background: 'var(--bg-overlay)',
              borderRadius: 3, overflow: 'hidden',
            }}>
              <div style={{
                height: '100%',
                width: `${stats.total > 0 ? (stats.paying / stats.total) * 100 : 0}%`,
                background: 'linear-gradient(90deg, var(--purple-bright), var(--green-bright))',
                borderRadius: 3,
                transition: 'width 0.5s ease',
              }} />
            </div>
            <span style={{
              fontSize: 16, fontWeight: 600,
              color: 'var(--green-bright)',
              fontFamily: 'var(--font-mono)',
              flexShrink: 0,
            }}>
              {stats.total > 0 ? Math.round((stats.paying / stats.total) * 100) : 0}%
            </span>
          </div>
        </div>
      )}

      {/* Customer groups */}
      {[
        { label: 'Paying', list: paying, color: 'var(--green-bright)' },
        { label: 'Sandbox', list: sandbox, color: 'var(--status-wip)' },
      ].filter(g => g.list.length > 0).map(group => (
        <div key={group.label}>
          {/* Group header */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8,
            marginBottom: 10,
          }}>
            <div style={{
              width: 8, height: 8, borderRadius: '50%',
              background: group.color,
              boxShadow: `0 0 8px ${group.color}`,
            }} />
            <span style={{
              fontFamily: 'var(--font-mono)', fontSize: 10,
              letterSpacing: '0.1em', color: group.color,
              textTransform: 'uppercase',
            }}>
              {group.label}
            </span>
            <span style={{
              background: `${group.color}22`,
              color: group.color,
              border: `1px solid ${group.color}44`,
              borderRadius: 4, padding: '1px 8px',
              fontSize: 10, fontFamily: 'var(--font-mono)',
            }}>
              {group.list.length}
            </span>
            <div style={{ flex: 1, height: '1px', background: 'var(--border-subtle)' }} />
          </div>

          {/* Customer cards */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {group.list.map(customer => (
              <div key={customer.id} style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
                borderLeft: `3px solid ${group.color}`,
                borderRadius: 'var(--radius-md)',
                padding: '12px 18px',
                display: 'flex', alignItems: 'center', gap: 14,
                transition: 'border-color 0.15s',
              }}
              onMouseEnter={e => (e.currentTarget as HTMLDivElement).style.borderColor = group.color}
              onMouseLeave={e => (e.currentTarget as HTMLDivElement).style.borderColor = 'var(--border-subtle)'}
              >
                {/* Avatar */}
                <div style={{
                  width: 32, height: 32, borderRadius: '50%',
                  background: `${group.color}18`,
                  border: `1.5px solid ${group.color}44`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 12, fontWeight: 600, color: group.color,
                  flexShrink: 0,
                }}>
                  {customer.name[0].toUpperCase()}
                </div>

                {/* Name + phone */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', marginBottom: 2 }}>
                    {customer.name}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                    {customer.phone}
                  </div>
                </div>

                {/* Active status */}
                <div style={{
                  display: 'flex', alignItems: 'center', gap: 5,
                  fontSize: 10, fontFamily: 'var(--font-mono)',
                  color: customer.isActive ? 'var(--green-bright)' : 'var(--text-muted)',
                }}>
                  <div style={{
                    width: 6, height: 6, borderRadius: '50%',
                    background: customer.isActive ? 'var(--green-bright)' : 'var(--text-muted)',
                    boxShadow: customer.isActive ? '0 0 6px var(--green-bright)' : 'none',
                  }} />
                  {customer.isActive ? 'active' : 'inactive'}
                </div>

                {/* Joined */}
                <div style={{
                  fontSize: 10, color: 'var(--text-muted)',
                  fontFamily: 'var(--font-mono)', flexShrink: 0,
                }}>
                  {timeAgo(customer.createdAt)}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}

      {customers.length === 0 && (
        <div style={{
          textAlign: 'center', padding: '48px 24px',
          color: 'var(--text-muted)', fontSize: 13,
          fontFamily: 'var(--font-mono)',
          border: '1px dashed var(--border-subtle)',
          borderRadius: 'var(--radius-lg)',
        }}>
          no customers yet
        </div>
      )}
    </div>
  )
}
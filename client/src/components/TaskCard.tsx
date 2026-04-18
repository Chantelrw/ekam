import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

export interface Task {
  id: number
  title: string
  status: 'TODO' | 'WIP' | 'DONE'
  assignee?: { name: string } | null
  createdAt: string
}

const STATUS_COLOR: Record<string, string> = {
  TODO: 'var(--status-todo)',
  WIP:  'var(--status-wip)',
  DONE: 'var(--status-done)',
}

function timeAgo(dateStr: string): string {
  const diff = (Date.now() - new Date(dateStr).getTime()) / 1000
  if (diff < 60)   return `${Math.floor(diff)}s ago`
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return `${Math.floor(diff / 86400)}d ago`
}

export default function TaskCard({ task }: { task: Task }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
    >
      <div
        className="animate-fade-in"
        style={{
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border-subtle)',
          borderLeft: `3px solid ${STATUS_COLOR[task.status]}`,
          borderRadius: 'var(--radius-md)',
          padding: '12px 14px',
          cursor: 'grab',
          transition: 'border-color 0.15s, box-shadow 0.15s, transform 0.15s',
          userSelect: 'none',
        }}
        onMouseEnter={e => {
          const el = e.currentTarget as HTMLDivElement
          el.style.borderColor = STATUS_COLOR[task.status]
          el.style.boxShadow = `0 0 16px ${STATUS_COLOR[task.status]}22`
          el.style.transform = 'translateY(-2px)'
        }}
        onMouseLeave={e => {
          const el = e.currentTarget as HTMLDivElement
          el.style.borderColor = 'var(--border-subtle)'
          el.style.boxShadow = 'none'
          el.style.transform = 'translateY(0)'
        }}
      >
        {/* Header row */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 8,
        }}>
          <span style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 10,
            color: 'var(--text-muted)',
          }}>
            #{task.id}
          </span>
          {task.assignee && (
            <div style={{
              width: 22,
              height: 22,
              borderRadius: '50%',
              background: 'var(--purple-dim)',
              border: '1px solid var(--purple-mid)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 10,
              color: 'var(--purple-bright)',
              fontWeight: 600,
            }}>
              {task.assignee.name[0].toUpperCase()}
            </div>
          )}
        </div>

        {/* Title */}
        <p style={{
          fontSize: 13,
          color: 'var(--text-primary)',
          lineHeight: 1.5,
          marginBottom: 10,
        }}>
          {task.title}
        </p>

        {/* Footer */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}>
          <span style={{
            fontSize: 11,
            color: 'var(--text-muted)',
          }}>
            {task.assignee?.name ?? 'unassigned'}
          </span>
          <span style={{
            fontSize: 10,
            color: 'var(--text-muted)',
            fontFamily: 'var(--font-mono)',
          }}>
            {timeAgo(task.createdAt)}
          </span>
        </div>
      </div>
    </div>
  )
}
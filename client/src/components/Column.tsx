import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import TaskCard, { type Task } from './TaskCard'

const STATUS_CONFIG = {
  TODO: { label: 'To Do',       color: 'var(--status-todo)',   glow: '#4a90e222' },
  WIP:  { label: 'In Progress', color: 'var(--status-wip)',    glow: '#f5a62322' },
  DONE: { label: 'Done',        color: 'var(--status-done)',   glow: '#00e67622' },
}

export default function Column({
  status,
  tasks,
}: {
  status: 'TODO' | 'WIP' | 'DONE'
  tasks: Task[]
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  const config = STATUS_CONFIG[status]

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      minWidth: 300,
      maxWidth: 340,
      flex: 1,
    }}>
      {/* Column header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '0 4px 14px',
        marginBottom: 4,
      }}>
        <div style={{
          width: 8,
          height: 8,
          borderRadius: '50%',
          background: config.color,
          boxShadow: `0 0 8px ${config.color}`,
        }} />
        <span style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 11,
          fontWeight: 500,
          letterSpacing: '0.1em',
          color: config.color,
        }}>
          {config.label.toUpperCase()}
        </span>
        <span style={{
          marginLeft: 'auto',
          background: `${config.color}22`,
          color: config.color,
          border: `1px solid ${config.color}44`,
          borderRadius: 4,
          padding: '1px 8px',
          fontSize: 11,
          fontFamily: 'var(--font-mono)',
        }}>
          {tasks.length}
        </span>
      </div>

      {/* Drop zone */}
      <div
        ref={setNodeRef}
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          padding: 8,
          borderRadius: 'var(--radius-lg)',
          border: `1px solid ${isOver ? config.color + '44' : 'var(--border-subtle)'}`,
          background: isOver ? config.glow : 'var(--bg-surface)',
          minHeight: 200,
          transition: 'all 0.2s ease',
        }}
      >
        <SortableContext
          items={tasks.map(t => t.id)}
          strategy={verticalListSortingStrategy}
        >
          {tasks.length === 0 ? (
            <div style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-muted)',
              fontSize: 12,
              fontFamily: 'var(--font-mono)',
            }}>
              empty
            </div>
          ) : (
            tasks.map(task => (
              <TaskCard key={task.id} task={task} />
            ))
          )}
        </SortableContext>
      </div>
    </div>
  )
}
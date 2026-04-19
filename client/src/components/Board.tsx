import { useState, useEffect, useCallback } from 'react'
import {
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
  DragOverlay,
  closestCorners,
} from '@dnd-kit/core'
import axios from 'axios'
import Column from './Column'
import TaskCard, { type Task } from './TaskCard'

type Status = 'TODO' | 'WIP' | 'DONE'

interface User {
  id: string
  name: string
  role: string
  team: string | null
}

export default function Board({ user }: { user: User }) {
  const [tasks, setTasks]         = useState<Task[]>([])
  const [activeTask, setActiveTask] = useState<Task | null>(null)
  const [loading, setLoading]     = useState(true)
  const [filter, setFilter]       = useState<'mine' | 'team'>('mine')

  const canSeeTeam = ['TEAM_LEAD', 'SUPER_HERO', 'ADMIN'].includes(user.role)

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 }
    })
  )

  const fetchTasks = useCallback(async () => {
    try {
      const params: any = { userId: user.id, role: user.role, team: user.team }
      if (filter === 'mine') params.filter = 'mine'
      const { data } = await axios.get('/api/tasks', { params })
      setTasks(data)
    } catch (err) {
      console.error('Failed to fetch tasks:', err)
    } finally {
      setLoading(false)
    }
  }, [filter, user.id, user.role, user.team])

  useEffect(() => {
    fetchTasks()
    const interval = setInterval(fetchTasks, 5000)
    return () => clearInterval(interval)
  }, [fetchTasks])

  function handleDragStart(event: DragStartEvent) {
    const task = tasks.find(t => t.id === event.active.id)
    if (task) setActiveTask(task)
  }

  function handleDragOver(event: DragOverEvent) {
    const { active, over } = event
    if (!over) return

    const activeId = active.id as number
    const overId = over.id

    const activeTask = tasks.find(t => t.id === activeId)
    if (!activeTask) return

    if (['TODO', 'WIP', 'DONE'].includes(overId as string)) {
      const newStatus = overId as Status
      if (activeTask.status !== newStatus) {
        setTasks(prev => prev.map(t =>
          t.id === activeId ? { ...t, status: newStatus } : t
        ))
      }
      return
    }

    const overTask = tasks.find(t => t.id === overId)
    if (!overTask) return

    if (activeTask.status !== overTask.status) {
      setTasks(prev => prev.map(t =>
        t.id === activeId ? { ...t, status: overTask.status } : t
      ))
    }
  }

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    setActiveTask(null)

    if (!over) return

    const activeId = active.id as number
    const task = tasks.find(t => t.id === activeId)
    if (!task) return

    try {
      await axios.patch(`/api/tasks/${activeId}`, { status: task.status })
    } catch (err) {
      console.error('Failed to update task:', err)
      fetchTasks()
    }
  }

  const columns: Status[] = ['TODO', 'WIP', 'DONE']

  if (loading) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        height: '100%', color: 'var(--text-muted)',
        fontFamily: 'var(--font-mono)', fontSize: 13,
      }}>
        loading...
      </div>
    )
  }

  const teamLabel = user.role === 'TEAM_LEAD'
    ? `${user.team ?? 'team'} team`
    : 'All teams'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, height: '100%' }}>

      {/* Filter tabs — only for TEAM_LEAD and above */}
      {canSeeTeam && (
        <div style={{ display: 'flex', gap: 8 }}>
          {[
            { id: 'mine' as const, label: 'My tasks' },
            { id: 'team' as const, label: teamLabel },
          ].map(f => (
            <button key={f.id} onClick={() => setFilter(f.id)} style={{
              background: filter === f.id ? 'var(--cyan-dim)' : 'none',
              border: `1px solid ${filter === f.id ? 'var(--cyan-mid)' : 'var(--border-subtle)'}`,
              borderRadius: 'var(--radius-sm)',
              color: filter === f.id ? 'var(--cyan-bright)' : 'var(--text-muted)',
              fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '0.08em',
              padding: '5px 14px', cursor: 'pointer', transition: 'all 0.15s',
            }}>
              {f.label.toUpperCase()}
            </button>
          ))}
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
        <div style={{ display: 'flex', gap: 20, height: '100%', alignItems: 'flex-start' }}>
          {columns.map(status => (
            <Column
              key={status}
              status={status}
              tasks={tasks.filter(t => t.status === status)}
            />
          ))}
        </div>

        <DragOverlay>
          {activeTask && <TaskCard task={activeTask} />}
        </DragOverlay>
      </DndContext>
    </div>
  )
}
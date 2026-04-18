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

export default function Board() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [activeTask, setActiveTask] = useState<Task | null>(null)
  const [loading, setLoading] = useState(true)

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 }
    })
  )

  const fetchTasks = useCallback(async () => {
    try {
      const { data } = await axios.get('http://localhost:3001/api/tasks')
      setTasks(data)
    } catch (err) {
      console.error('Failed to fetch tasks:', err)
    } finally {
      setLoading(false)
    }
  }, [])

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

    // Dropped over a column
    if (['TODO', 'WIP', 'DONE'].includes(overId as string)) {
      const newStatus = overId as Status
      if (activeTask.status !== newStatus) {
        setTasks(prev => prev.map(t =>
          t.id === activeId ? { ...t, status: newStatus } : t
        ))
      }
      return
    }

    // Dropped over another task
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

    // Persist status change to backend
    try {
      await axios.patch(`http://localhost:3001/api/tasks/${activeId}`, {
        status: task.status
      })
    } catch (err) {
      console.error('Failed to update task:', err)
      fetchTasks() // revert on error
    }
  }

  const columns: Status[] = ['TODO', 'WIP', 'DONE']

  if (loading) {
    return (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100%',
        color: 'var(--text-muted)',
        fontFamily: 'var(--font-mono)',
        fontSize: 13,
      }}>
        loading...
      </div>
    )
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
    >
      <div style={{
        display: 'flex',
        gap: 20,
        height: '100%',
        alignItems: 'flex-start',
      }}>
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
  )
}
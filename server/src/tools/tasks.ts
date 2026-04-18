/**
 * tasks.ts — Task Management Tools
 *
 * Claude tool implementations for the Ekam kanban board.
 *
 * Tools: createTask · updateTaskStatus · assignTask · getTasks · deleteTask
 *
 * Permission model:
 * - MEMBER: create, update, assign, list, delete own tasks
 * - TEAM_LEAD: all member permissions + delete team tasks
 * - ADMIN: full access
 *
 * All task mutations are logged to ActivityLog for the dashboard feed.
 */
import prisma from '../db/prisma';
import { requireRole } from '../middleware/roleGate';

export async function createTask(
  userRole: string,
  userId: string,
  title: string,
  assigneeName?: string
) {
  const { allowed, message } = requireRole(userRole, 'MEMBER', 'create_task');
  if (!allowed) return { error: message };

  let assigneeId: string | undefined;

  if (assigneeName) {
    const assignee = await prisma.user.findFirst({
      where: { name: { contains: assigneeName, mode: 'insensitive' } }
    });
    assigneeId = assignee?.id;
  }

  const task = await prisma.task.create({
    data: {
      title,
      status: 'TODO',
      createdById: userId,
      assigneeId,
    }
  });

  await prisma.activityLog.create({
    data: {
      action: 'CREATED',
      actorId: userId,
      taskId: task.id,
      detail: title,
    }
  });

  return { task };
}

export async function updateTaskStatus(
  userRole: string,
  userId: string,
  taskId: number,
  status: 'TODO' | 'WIP' | 'DONE'
) {
  const { allowed, message } = requireRole(userRole, 'MEMBER', 'update_task_status');
  if (!allowed) return { error: message };

  const task = await prisma.task.findUnique({ where: { id: taskId } });
  if (!task) return { error: `Task #${taskId} not found.` };

  const updated = await prisma.task.update({
    where: { id: taskId },
    data: { status }
  });

  await prisma.activityLog.create({
    data: {
      action: 'STATUS_CHANGED',
      actorId: userId,
      taskId: task.id,
      detail: `${task.status} → ${status}`,
    }
  });

  return { task: updated };
}

export async function assignTask(
  userRole: string,
  userId: string,
  taskId: number,
  assigneeName: string
) {
  const { allowed, message } = requireRole(userRole, 'MEMBER', 'assign_task');
  if (!allowed) return { error: message };

  const task = await prisma.task.findUnique({ where: { id: taskId } });
  if (!task) return { error: `Task #${taskId} not found.` };

  const assignee = await prisma.user.findFirst({
    where: { name: { contains: assigneeName, mode: 'insensitive' } }
  });
  if (!assignee) return { error: `User "${assigneeName}" not found.` };

  const updated = await prisma.task.update({
    where: { id: taskId },
    data: { assigneeId: assignee.id }
  });

  await prisma.activityLog.create({
    data: {
      action: 'ASSIGNED',
      actorId: userId,
      taskId: task.id,
      detail: assignee.name,
    }
  });

  return { task: updated };
}

export async function getTasks(
  userRole: string,
  userId: string,
  filter: { assigneeName?: string; status?: 'TODO' | 'WIP' | 'DONE'; team?: string; mine?: boolean }
) {
  const { allowed, message } = requireRole(userRole, 'MEMBER', 'get_tasks');
  if (!allowed) return { error: message };

  const where: any = {};

  if (filter.mine) {
    where.OR = [{ createdById: userId }, { assigneeId: userId }];
  }

  if (filter.status) where.status = filter.status;
  if (filter.team) where.team = filter.team;

  if (filter.assigneeName) {
    const assignee = await prisma.user.findFirst({
      where: { name: { contains: filter.assigneeName, mode: 'insensitive' } }
    });
    if (assignee) where.assigneeId = assignee.id;
  }

  const tasks = await prisma.task.findMany({
    where,
    include: {
      assignee: { select: { name: true, role: true } },
      createdBy: { select: { name: true } }
    },
    orderBy: { updatedAt: 'desc' },
    take: 20
  });

  return { tasks };
}

export async function deleteTask(
  userRole: string,
  userId: string,
  taskId: number
) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: {
      assignee: { select: { id: true, team: true } },
      createdBy: { select: { id: true, team: true } }
    }
  });

  if (!task) return { error: `Task #${taskId} not found.` };

  const callerUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, team: true }
  });

  if (!callerUser) return { error: 'User not found.' };

  // MEMBER — can only delete their own tasks
  if (callerUser.role === 'MEMBER') {
    const isOwn = task.createdById === userId || task.assigneeId === userId;
    if (!isOwn) {
      return { error: `You can only delete your own tasks.` };
    }
  }

  // TEAM_LEAD — can delete tasks belonging to their team only
  if (callerUser.role === 'TEAM_LEAD') {
    const taskOwnerTeam = task.assignee?.team ?? task.createdBy?.team;
    if (taskOwnerTeam && taskOwnerTeam !== callerUser.team) {
      return { error: `You can only delete tasks within your team (${callerUser.team}).` };
    }
  }

  // ADMIN and SUPER_HERO — can delete anything (no extra check needed)

  await prisma.activityLog.deleteMany({ where: { taskId } });
  await prisma.task.delete({ where: { id: taskId } });

  return { success: true, deleted: task.title };
}
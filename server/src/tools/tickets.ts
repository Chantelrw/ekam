/**
 * tickets.ts — Support Ticket Tools
 *
 * Claude tool implementations for customer support ticket management.
 *
 * Tools: createTicket · getTicket · getOpenTickets · updateTicket · createEscalation
 *
 * Escalation flow: when createEscalation is called, the system finds an
 * available SUPER_HERO, compiles a conversation summary, and sends
 * immediate Linq notifications to the handler + their manager.
 */
import prisma from '../db/prisma';
import { requireRole } from '../middleware/roleGate';

export async function createTicket(
  userRole: string,
  userId: string,
  data: { title: string; description: string; priority?: string }
) {
  const { allowed, message } = requireRole(userRole, 'CUSTOMER_SANDBOX', 'create_ticket');
  if (!allowed) return { error: message };

  const ticket = await prisma.ticket.create({
    data: {
      title: data.title,
      description: data.description,
      priority: (data.priority?.toUpperCase() as any) ?? 'MEDIUM',
      createdById: userId,
    }
  });

  await prisma.activityLog.create({
    data: {
      action: 'CREATED',
      actorId: userId,
      ticketId: ticket.id,
      detail: data.title,
    }
  });

  return { ticket };
}

export async function getTicket(
  userRole: string,
  ticketId: number
) {
  const { allowed, message } = requireRole(userRole, 'MEMBER', 'get_ticket');
  if (!allowed) return { error: message };

  const ticket = await prisma.ticket.findUnique({
    where: { id: ticketId },
    include: {
      messages: { orderBy: { createdAt: 'asc' } },
      assignee: { select: { name: true } },
      createdBy: { select: { name: true } },
      escalation: true,
    }
  });

  if (!ticket) return { error: `Ticket #${ticketId} not found.` };
  return { ticket };
}

export async function getOpenTickets(
  userRole: string,
  filter: { assigneeName?: string; priority?: string }
) {
  const { allowed, message } = requireRole(userRole, 'TEAM_LEAD', 'get_open_tickets');
  if (!allowed) return { error: message };

  const where: any = {
    status: { in: ['OPEN', 'IN_PROGRESS', 'ESCALATED'] }
  };

  if (filter.priority) where.priority = filter.priority.toUpperCase();

  if (filter.assigneeName) {
    const assignee = await prisma.user.findFirst({
      where: { name: { contains: filter.assigneeName, mode: 'insensitive' } }
    });
    if (assignee) where.assigneeId = assignee.id;
  }

  const tickets = await prisma.ticket.findMany({
    where,
    include: {
      assignee: { select: { name: true } },
      createdBy: { select: { name: true } },
    },
    orderBy: { createdAt: 'asc' },
    take: 20,
  });

  return { tickets };
}

export async function updateTicket(
  userRole: string,
  userId: string,
  ticketId: number,
  data: { status?: string; note?: string }
) {
  const { allowed, message } = requireRole(userRole, 'MEMBER', 'update_ticket');
  if (!allowed) return { error: message };

  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) return { error: `Ticket #${ticketId} not found.` };

  const updated = await prisma.ticket.update({
    where: { id: ticketId },
    data: {
      ...(data.status ? { status: data.status.toUpperCase() as any } : {}),
      ...(data.status === 'RESOLVED' ? { resolvedAt: new Date() } : {}),
    }
  });

  if (data.note) {
    // Get the user's name to display instead of ID
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { name: true }
    });

    await prisma.ticketMessage.create({
      data: {
        ticketId,
        fromPhone: user?.name ?? userId,
        body: data.note,
        isUser: false,
      }
    });
  }

  await prisma.activityLog.create({
    data: {
      action: 'UPDATED',
      actorId: userId,
      ticketId,
      detail: data.status ?? data.note ?? '',
    }
  });

  return { ticket: updated };
}

export async function createEscalation(
  userRole: string,
  userId: string,
  ticketId: number,
  summary: string
) {
  const { allowed, message } = requireRole(userRole, 'CUSTOMER_SANDBOX', 'create_escalation');
  if (!allowed) return { error: message };

  const ticket = await prisma.ticket.findUnique({
    where: { id: ticketId },
    include: { escalation: true }
  });
  if (!ticket) return { error: `Ticket #${ticketId} not found.` };
  if (ticket.escalation) return { error: `Ticket #${ticketId} is already escalated.` };

  // Find available super_hero
  const superHero = await prisma.user.findFirst({
    where: { role: 'SUPER_HERO', isActive: true }
  });

  const notified = [superHero?.phone].filter(Boolean) as string[];

  const escalation = await prisma.escalation.create({
    data: {
      ticketId,
      handlerId: superHero?.id,
      summary,
      notifiedPhones: notified,
    }
  });

  await prisma.ticket.update({
    where: { id: ticketId },
    data: { status: 'ESCALATED' }
  });

  await prisma.activityLog.create({
    data: {
      action: 'ESCALATED',
      actorId: userId,
      ticketId,
      detail: summary.slice(0, 100),
    }
  });

  return { escalation, notified };
}
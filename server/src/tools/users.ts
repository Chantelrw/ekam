/**
 * users.ts — User & Role Management Tools
 *
 * Claude tool implementations for managing Linq employee roles.
 *
 * Tools: updateLeRole
 *
 * Only ADMIN can change roles. Role changes are logged to ActivityLog.
 * Sub-roles are informational and AI-suggested based on team context.
 */
import prisma from '../db/prisma';
import { requireRole } from '../middleware/roleGate';

export async function updateLeRole(
  userRole: string,
  actorId: string,
  nameOrPhone: string,
  newRole: string,
  subRole?: string
) {
  const { allowed, message } = requireRole(userRole, 'ADMIN', 'update_le_role');
  if (!allowed) return { error: message };

  const target = await prisma.user.findFirst({
    where: {
      OR: [
        { name: { contains: nameOrPhone, mode: 'insensitive' } },
        { phone: nameOrPhone }
      ]
    }
  });

  if (!target) return { error: `User "${nameOrPhone}" not found.` };

  const updated = await prisma.user.update({
    where: { id: target.id },
    data: {
      role: newRole as any,
      ...(subRole ? { subRole: subRole as any } : {})
    }
  });

  await prisma.activityLog.create({
    data: {
      action: 'UPDATED',
      actorId,
      detail: `${target.name} role → ${newRole}${subRole ? ` (${subRole})` : ''}`,
    }
  });

  return { user: updated };
}
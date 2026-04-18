/**
 * servers.ts — Server & Infrastructure Tools
 *
 * Claude tool implementations for server registration and health monitoring.
 *
 * Tools: getServerStatus · getIncidents · registerServer · setMaintenance
 *
 * Note: Monitoring API keys are never stored in the DB. The monitoringKeyRef
 * field holds a Doppler reference ID. Call getSecret(ref) to retrieve
 * the actual key when making monitoring API calls.
 */

import prisma from '../db/prisma';
import { requireRole } from '../middleware/roleGate';
import { getSecret } from '../secrets/vault';

export async function getServerStatus(
  userRole: string,
  filter: { name?: string; env?: string }
) {
  const { allowed, message } = requireRole(userRole, 'MEMBER', 'get_server_status');
  if (!allowed) return { error: message };

  const where: any = {};
  if (filter.name) where.name = { contains: filter.name, mode: 'insensitive' };
  if (filter.env)  where.env = filter.env.toUpperCase();

  const servers = await prisma.server.findMany({
    where,
    include: {
      assignee: { select: { name: true } },
      incidents: {
        where: { resolvedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 1,
      }
    },
    orderBy: { name: 'asc' }
  });

  return { servers };
}

export async function getIncidents(
  userRole: string,
  filter: { resolved?: boolean; since?: string }
) {
  const { allowed, message } = requireRole(userRole, 'MEMBER', 'get_incidents');
  if (!allowed) return { error: message };

  const where: any = {};
  if (filter.resolved === false) where.resolvedAt = null;
  if (filter.resolved === true)  where.resolvedAt = { not: null };
  if (filter.since) where.createdAt = { gte: new Date(filter.since) };

  const incidents = await prisma.incident.findMany({
    where,
    include: { server: { select: { name: true, env: true } } },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });

  return { incidents };
}

export async function registerServer(
  userRole: string,
  userId: string,
  data: {
    name: string;
    host: string;
    env: string;
    assigneeName?: string;
    secretRef?: string;
  }
) {
  const { allowed, message } = requireRole(userRole, 'TEAM_LEAD', 'register_server');
  if (!allowed) return { error: message };

  let assigneeId: string | undefined;
  if (data.assigneeName) {
    const assignee = await prisma.user.findFirst({
      where: { name: { contains: data.assigneeName, mode: 'insensitive' } }
    });
    assigneeId = assignee?.id;
  }

  const existing = await prisma.server.findUnique({ where: { name: data.name } });
  if (existing) return { error: `Server "${data.name}" already registered.` };

  const server = await prisma.server.create({
    data: {
      name: data.name,
      host: data.host,
      env: data.env.toUpperCase() as any,
      status: 'UNKNOWN',
      registeredById: userId,
      assigneeId,
      monitoringKeyRef: data.secretRef,
    }
  });

  await prisma.activityLog.create({
    data: {
      action: 'REGISTERED',
      actorId: userId,
      serverId: server.id,
      detail: `${server.name} (${server.env})`,
    }
  });

  return { server };
}

export async function setMaintenance(
  userRole: string,
  userId: string,
  serverName: string,
  enabled: boolean
) {
  const { allowed, message } = requireRole(userRole, 'ADMIN', 'set_maintenance');
  if (!allowed) return { error: message };

  const server = await prisma.server.findUnique({ where: { name: serverName } });
  if (!server) return { error: `Server "${serverName}" not found.` };

  const updated = await prisma.server.update({
    where: { name: serverName },
    data: { status: enabled ? 'MAINTENANCE' : 'ACTIVE' }
  });

  await prisma.activityLog.create({
    data: {
      action: 'UPDATED',
      actorId: userId,
      serverId: server.id,
      detail: enabled ? 'maintenance on' : 'maintenance off',
    }
  });

  return { server: updated };
}
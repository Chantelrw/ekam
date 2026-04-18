/**
 * notifications.ts — Notification & Digest Tools
 *
 * Claude tool implementations for notification preferences and the EOD
 * digest queue.
 *
 * Tools: setNotificationPref · getNotificationPref · queueDigestItem
 *        getPendingDigestItems · markDigestItemsSent
 *
 * Preferences: ALL · FAILURES_ONLY · DIGEST_ONLY
 * Items queued via queueDigestItem are batch-sent at 17:00 by the scheduler.
 */
import prisma from '../db/prisma';
import { requireRole } from '../middleware/roleGate';

export async function setNotificationPref(
  userRole: string,
  userId: string,
  pref: string
) {
  const { allowed, message } = requireRole(userRole, 'MEMBER', 'set_notification_pref');
  if (!allowed) return { error: message };

  const validPrefs = ['ALL', 'FAILURES_ONLY', 'DIGEST_ONLY'];
  const normalized = pref.toUpperCase().replace(' ', '_');

  if (!validPrefs.includes(normalized)) {
    return { error: `Invalid preference. Choose: all, failures_only, or digest_only` };
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data: { notificationPref: normalized as any }
  });

  return { pref: user.notificationPref };
}

export async function getNotificationPref(
  userRole: string,
  userId: string
) {
  const { allowed, message } = requireRole(userRole, 'MEMBER', 'get_notification_pref');
  if (!allowed) return { error: message };

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { notificationPref: true }
  });

  return { pref: user?.notificationPref ?? 'ALL' };
}

export async function queueDigestItem(
  recipientId: string,
  itemType: string,
  detail: string,
  metadata?: object
) {
  await prisma.digestItem.create({
    data: {
      recipientId,
      itemType: itemType as any,
      detail,
      metadata: metadata ?? {},
    }
  });
}

export async function getPendingDigestItems(recipientId: string) {
  return prisma.digestItem.findMany({
    where: { recipientId, sentAt: null },
    orderBy: { createdAt: 'asc' }
  });
}

export async function markDigestItemsSent(ids: number[]) {
  await prisma.digestItem.updateMany({
    where: { id: { in: ids } },
    data: { sentAt: new Date() }
  });
}
/**
 * scheduler.ts — Cron Job Runner
 *
 * Runs background jobs on a schedule. Currently manages:
 * - EOD digest at 17:00 daily
 *
 * Also exports triggerDigestNow() for manual testing via the
 * POST /api/digest/trigger endpoint or the "digest now" text command.
 */
import { runDigest } from './digest';

function shouldRunDigest(): boolean {
  const now = new Date();
  return now.getHours() === 17 && now.getMinutes() === 0;
}

let lastDigestRun: string | null = null;

export function startScheduler() {
  console.log('[SCHEDULER] Started — digest runs at 17:00');

  setInterval(async () => {
    const now = new Date();
    const dateKey = now.toDateString();

    if (shouldRunDigest() && lastDigestRun !== dateKey) {
      lastDigestRun = dateKey;
      await runDigest();
    }
  }, 60 * 1000); // check every minute
}

// Manual trigger for testing
export async function triggerDigestNow() {
  console.log('[SCHEDULER] Manual digest triggered');
  await runDigest();
}
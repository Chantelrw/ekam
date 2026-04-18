
/**
 * digest.ts — EOD Digest Compiler
 *
 * Compiles and sends end-of-day summaries to all active Linq employees
 * whose notification preference is ALL or DIGEST_ONLY.
 *
 * Process:
 * 1. Finds all recipients with pending digest items
 * 2. Passes the event list to Claude to write a natural language summary
 * 3. Sends the summary via Linq API
 * 4. Marks all items as sent
 *
 * Digest items are queued throughout the day by the GitHub/GitLab webhook
 * handlers for low-urgency events (passing builds, staging deploys, etc.)
 */
import Anthropic from '@anthropic-ai/sdk';
import prisma from '../db/prisma';
import { getPendingDigestItems, markDigestItemsSent } from '../tools/notifications';
import { sendLinqMessage } from '../webhooks/linqClient';

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

async function compileDigestSummary(items: any[]): Promise<string> {
  if (!items.length) return '';

  const itemList = items
    .map(i => `- [${i.itemType}] ${i.detail}`)
    .join('\n');

  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 512,
    messages: [{
      role: 'user',
      content: `You are Ekam, an ops agent. Write a concise end-of-day digest summary for a developer based on these events from today. Keep it short, friendly, and scannable. Use plain text only — no markdown, no bold, no bullet symbols. Just clean sentences.\n\nEvents:\n${itemList}`
    }]
  });

  const block = response.content.find(b => b.type === 'text') as Anthropic.TextBlock;
  return block?.text ?? '';
}

export async function runDigest() {
  console.log('[DIGEST] Starting EOD digest run...');

  // Get all active LEs with digest or all preference
  const recipients = await prisma.user.findMany({
    where: {
      isActive: true,
      role: { in: ['ADMIN', 'SUPER_HERO', 'TEAM_LEAD', 'MEMBER'] },
      notificationPref: { in: ['ALL', 'DIGEST_ONLY'] },
    },
    select: { id: true, phone: true, name: true, notificationPref: true }
  });

  console.log(`[DIGEST] Found ${recipients.length} recipients`);

  for (const recipient of recipients) {
    try {
      const items = await getPendingDigestItems(recipient.id);

      if (!items.length) {
        console.log(`[DIGEST] No pending items for ${recipient.name}`);
        continue;
      }

      console.log(`[DIGEST] Compiling ${items.length} items for ${recipient.name}`);

      const summary = await compileDigestSummary(items);

      if (!summary) continue;

      const message = `Ekam EOD Digest — ${new Date().toLocaleDateString()}\n\n${summary}\n\n${items.length} event${items.length !== 1 ? 's' : ''} total.`;

      await sendLinqMessage(recipient.phone, message);
      await markDigestItemsSent(items.map(i => i.id));

      console.log(`[DIGEST] Sent digest to ${recipient.name}`);
    } catch (err) {
      console.error(`[DIGEST] Error for ${recipient.name}:`, err);
    }
  }

  console.log('[DIGEST] EOD digest run complete.');
}
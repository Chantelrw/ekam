/**
 * linq.ts — Inbound Linq Webhook Handler
 *
 * Central message processor for all inbound iMessage, RCS, and SMS
 * messages received via the Linq API.
 *
 * Processing pipeline (in order):
 * 1. Parse v3 webhook payload (event_type, sender_handle, parts)
 * 2. Verify Linq HMAC signature (x-linq-signature header)
 * 3. Get or create user + session
 * 4. Filter Linq sandbox activation messages (hello world)
 * 5. Check for special commands (clear context, digest now)
 * 6. Check for pending confirmation (destructive action gates)
 * 7. Secret interceptor — strip credentials before Claude sees them
 * 8. Skip onboarding for known users (name !== phone)
 * 9. Run onboarding flow for new/unknown users
 * 10. Pass to Claude for natural language processing
 * 11. Send reply via Linq API
 *
 * Signature verification: HMAC-SHA256 using LINQ_WEBHOOK_SECRET.
 * Secrets never reach Claude — intercepted and stored in Doppler.
 */

import { handleMessage } from '../ai/claude';
import { sendLinqMessage } from './linqClient';
import { Request, Response } from 'express';
import prisma from '../db/prisma';
import crypto from 'crypto';
import { secretInterceptor } from '../middleware/secretInterceptor';
import { handleOnboarding } from './onboarding';
import { handleConfirmation } from './confirmation';

export function verifyLinqSignature(req: Request): boolean {
  const secret = process.env.LINQ_WEBHOOK_SECRET;
  if (!secret) return true; // no secret = dev mode, allow all

  const sig = req.headers['x-linq-signature'] as string;
  if (!sig) return false;

  const body = (req as any).rawBody || JSON.stringify(req.body);

  const expected = 'sha256=' + crypto
    .createHmac('sha256', secret)
    .update(body)
    .digest('hex');

  try {
    return crypto.timingSafeEqual(
      Buffer.from(sig),
      Buffer.from(expected)
    );
  } catch {
    return false;
  }
}

export async function handleLinqWebhook(
  req: Request,
  res: Response
): Promise<void> {
  res.status(200).json({ ok: true });

  const payload = req.body;

  // Support both v2 and v3 event formats
  const eventType = payload.event_type ?? payload.event;
  if (eventType !== 'message.received') return;

  // Extract fields from v3 format
  const data = payload.data;
  const from = data?.sender_handle?.handle ?? data?.from;
  const text = data?.parts?.[0]?.value ?? data?.text;
  const messageId = data?.id;
  const chatId = data?.chat?.id;
  const service = data?.service ?? 'SMS';

  if (!from || !text) {
    console.log('[WEBHOOK] Missing from or text — ignoring');
    return;
  }

  console.log(`[WEBHOOK] chatId: ${chatId}, from: ${from}, service: ${service}`);
  try {
    let user = await prisma.user.findUnique({ where: { phone: from } });
    if (!user) {
      user = await prisma.user.create({
        data: { phone: from, name: from, role: 'MEMBER' }
      });
      await prisma.session.create({
        data: { userId: user.id, state: 'IDLE' }
      });
    }

    let session = await prisma.session.findUnique({ where: { userId: user.id } });
    if (!session) {
      session = await prisma.session.create({
        data: { userId: user.id, state: 'IDLE' }
      });
    }

    // ── Linq sandbox activation message ──────────────────────────────────
    const activationPhrases = ['hello world', 'hello, world', 'helloworld'];
    if (activationPhrases.includes(text.toLowerCase().trim())) {
      console.log('[WEBHOOK] Linq activation message — resuming onboarding');
      // Check if they have a pending onboarding step
      const draft = (session.draft as any) ?? {};
      if (draft.onboardingStep === 'invited_name') {
        await sendLinqMessage(from, `Hi! Let's get you set up. What's your name?`, service);
      } else if (draft.onboardingStep === 'customer_name') {
        await sendLinqMessage(from, `Hi! Let's get you set up. What's your name or company name?`, service);
      } else {
        // No pending step — treat as new user, start onboarding
        await sendLinqMessage(from, `Hi! Let's get you set up.\n\nWhat's your name?`, service);
      }
      return;
    }

    // ── Check for pending confirmation first ─────────────────────────────
    const confirmationHandled = await handleConfirmation(
      session, text, user.id, user.role, user.name, from, service
    );
    if (confirmationHandled) return;

    // ── Skip onboarding for known users ──────────────────────────────────
    const isKnownUser = user.name !== from;
    if (!isKnownUser) {
      const handled = await handleOnboarding(user, session, from, text);
      if (handled) return;
    }

    // ── Context clear command ─────────────────────────────────────────────
    const clearTriggers = ['clear context', 'reset context', 'clear memory', 'reset', 'start over', 'forget everything'];
    if (clearTriggers.some(t => text.toLowerCase().includes(t))) {
      await prisma.conversationMessage.deleteMany({ where: { userId: user.id } });
      await sendLinqMessage(from, `Context cleared. Fresh start — what do you need?`, service);
      return;
    }

    // ── Digest trigger ───────────────────────────────────────────────────
    if (text.toLowerCase().trim() === 'digest now' || text.toLowerCase().trim() === 'send digest') {
      const { triggerDigestNow } = await import('../jobs/scheduler');
      await triggerDigestNow();
      await sendLinqMessage(from, `Digest triggered — check your messages in a moment.`, service);
      return;
    }

    // ── Secret interceptor ───────────────────────────────────────────────
    const { intercepted } = await secretInterceptor(from, text);
    if (intercepted) {
      console.log('[WEBHOOK] Secret intercepted — sending confirmation');
      await sendLinqMessage(from, `🔒 Stored securely. What would you like to do next?`, service);
      return;
    }

    console.log(`[WEBHOOK] User: ${user.role} | Message for AI: ${text}`);

    const reply = await handleMessage(
      text,
      user.role,
      user.id,
      user.name
    );

    console.log(`[WEBHOOK] Reply: ${reply}`);

    await sendLinqMessage(from, reply, service, chatId);

  } catch (err) {
    console.error('[WEBHOOK] Error processing message:', err);
  }
}
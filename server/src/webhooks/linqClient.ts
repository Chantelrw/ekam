/**
 * linqClient.ts — Outbound Linq API Client
 *
 * Sends messages and typing indicators via the Linq Partner API v3.
 * Includes a daily rate limit guard to prevent sandbox limit exhaustion.
 *
 * Message format uses the v3 parts array:
 *   { from, to: [phone], message: { parts: [{ type: "text", value }] } }
 *
 * Falls back to console.log mock when LINQ_API_TOKEN is not set,
 * allowing local development without a Linq account.
 */

const LINQ_BASE = 'https://api.linqapp.com/api/partner/v3';

// In-memory rate limit tracker — resets at midnight
// key: phone number, value: { count, date }
const rateLimitMap = new Map<string, { count: number; date: string }>();

const DAILY_LIMIT = parseInt(process.env.LINQ_DAILY_LIMIT ?? '80'); // leave buffer below sandbox cap

function getTodayKey(): string {
  return new Date().toISOString().split('T')[0]; // YYYY-MM-DD
}

function checkRateLimit(phone: string): { allowed: boolean; count: number } {
  const today = getTodayKey();
  const entry = rateLimitMap.get(phone);

  if (!entry || entry.date !== today) {
    rateLimitMap.set(phone, { count: 0, date: today });
    return { allowed: true, count: 0 };
  }

  if (entry.count >= DAILY_LIMIT) {
    return { allowed: false, count: entry.count };
  }

  return { allowed: true, count: entry.count };
}

function incrementRateLimit(phone: string): void {
  const today = getTodayKey();
  const entry = rateLimitMap.get(phone);
  if (entry && entry.date === today) {
    entry.count++;
  } else {
    rateLimitMap.set(phone, { count: 1, date: today });
  }
}

export function getRateLimitStatus(phone?: string): object {
  const today = getTodayKey();
  if (phone) {
    const entry = rateLimitMap.get(phone);
    return {
      phone,
      count: entry?.date === today ? entry.count : 0,
      limit: DAILY_LIMIT,
      remaining: DAILY_LIMIT - (entry?.date === today ? entry.count : 0),
      date: today,
    };
  }

  // All phones
  const all: Record<string, any> = {};
  for (const [p, entry] of rateLimitMap.entries()) {
    if (entry.date === today) {
      all[p] = { count: entry.count, remaining: DAILY_LIMIT - entry.count };
    }
  }
  return all;
}

export async function sendLinqMessage(
  to: string,
  text: string,
  preferredService?: string,
  chatId?: string
): Promise<void> {
  const token = process.env.LINQ_API_TOKEN;
  const from  = process.env.LINQ_FROM_NUMBER;

  if (!token || !from) {
    console.log(`[MOCK SMS → ${to}]: ${text}`);
    return;
  }

  // ── Rate limit check ──────────────────────────────────────────────────
  const { allowed, count } = checkRateLimit(to);
  if (!allowed) {
    console.warn(`[LINQ] Rate limit reached for ${to} (${count}/${DAILY_LIMIT} today) — message dropped`);
    console.warn(`[LINQ] Dropped message: ${text.slice(0, 80)}...`);
    return;
  }

  // Warn when approaching limit
  if (count >= DAILY_LIMIT - 10) {
    console.warn(`[LINQ] Warning: ${to} approaching daily limit (${count}/${DAILY_LIMIT})`);
  }

  const body = {
    from,
    to: [to],
    message: {
      parts: [{ type: 'text', value: text }]
    }
  };

  try {
    const res = await fetch(`${LINQ_BASE}/chats`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const err = await res.text();
      console.error('[LINQ] Send failed:', err);

      // If Linq itself returns a rate limit error, block further sends today
      if (res.status === 429) {
        rateLimitMap.set(to, { count: DAILY_LIMIT, date: getTodayKey() });
        console.warn(`[LINQ] 429 received — marking ${to} as rate limited for today`);
      }
    } else {
      incrementRateLimit(to);
      console.log(`[LINQ] Sent to ${to} (${count + 1}/${DAILY_LIMIT} today)`);
    }
  } catch (err) {
    console.error('[LINQ] Network error:', err);
  }
}

export async function sendTypingIndicator(to: string, action: 'start' | 'stop'): Promise<void> {
  const token = process.env.LINQ_API_TOKEN;
  const from  = process.env.LINQ_FROM_NUMBER;
  if (!token || !from) return;

  await fetch(`${LINQ_BASE}/typing-indicators`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ to, from, action }),
  });
}
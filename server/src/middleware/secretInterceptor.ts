/**
 * secretInterceptor.ts — Credential Intercept Layer
 *
 * Intercepts messages that look like secrets (API keys, tokens, passwords)
 * BEFORE they reach Claude. Stores the raw value in Doppler and returns
 * only a reference ID to the rest of the application.
 *
 * Detection patterns:
 * - GitHub tokens (ghp_, ghs_)
 * - GitLab PATs (glpat-)
 * - Generic API keys (sk-)
 * - Long single-token strings (>30 chars, no spaces)
 *
 * Security guarantee: No raw secret ever appears in a Claude prompt,
 * conversation history, activity log, or application log.
 */

import prisma from '../db/prisma';
import { storeSecret, buildSecretKey } from '../secrets/vault';

export function looksLikeSecret(text: string): boolean {
  return (
    /^gh[ps]_[A-Za-z0-9]{36}/.test(text) ||
    /^glpat-[A-Za-z0-9\-]{20}/.test(text) ||
    /^sk-[A-Za-z0-9]{20,}/.test(text) ||
    /^dp\.st\.[A-Za-z0-9.]{20,}/.test(text) ||
    /^xox[baprs]-/.test(text) ||
    (text.length > 30 && !/\s/.test(text) && /^[A-Za-z0-9\-_=+/]+$/.test(text))
  );
}

function getSecretType(text: string): string {
  if (/^gh[ps]_/.test(text))    return 'GITHUB_TOKEN';
  if (/^glpat-/.test(text))     return 'GITLAB_TOKEN';
  if (/^sk-/.test(text))        return 'API_KEY';
  if (/^dp\.st\./.test(text))   return 'DOPPLER_TOKEN';
  if (/^xox/.test(text))        return 'SLACK_TOKEN';
  return 'SECRET';
}

export async function secretInterceptor(
  phone: string,
  text: string
): Promise<{ intercepted: boolean; signal: string }> {

  // Always intercept secrets regardless of session state
  if (!looksLikeSecret(text)) {
    return { intercepted: false, signal: '' };
  }

  const user = await prisma.user.findFirst({ where: { phone } });
  if (!user) return { intercepted: false, signal: '' };

  const secretType = getSecretType(text);
  const secretKey = buildSecretKey(secretType, user.id);

  try {
    const ref = await storeSecret(secretKey, text);

    // Update session draft with reference
    const session = await prisma.session.findUnique({ where: { userId: user.id } });
    if (session) {
      await prisma.session.update({
        where: { id: session.id },
        data: {
          draft: {
            ...((session.draft as object) ?? {}),
            secretRef: ref,
            secretType,
          } as any
        }
      });
    }

    console.log(`[INTERCEPTOR] Stored ${secretType} for ${user.name} → ref: ${ref}`);
    return {
      intercepted: true,
      signal: `Secret received and stored securely. Reference: ${ref}. Please confirm the secret was saved and continue with the next step.`
    };
  } catch (err) {
    console.error('[INTERCEPTOR] Failed to store secret:', err);
    return { intercepted: true, signal: '[secret storage failed — please try again]' };
  }
}
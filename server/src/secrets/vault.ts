/**
 * vault.ts — Doppler Secrets Manager Wrapper
 *
 * Thin wrapper around the Doppler SDK for storing, retrieving, and
 * deleting user-submitted credentials at runtime.
 *
 * Secret naming convention: {TYPE}_{USER_ID_UPPERCASE}
 * e.g. GITHUB_TOKEN_2BBD7FEE_FFCC_4176_A886_3290DFF9D9C0
 *
 * The DB never stores raw values — only the Doppler secret name (reference).
 * Tools call getSecret(ref) when they need the actual value for an API call.
 */

import { DopplerSDK } from '@dopplerhq/node-sdk';

const doppler = new DopplerSDK({ accessToken: process.env.DOPPLER_TOKEN });

const PROJECT = 'ekam-linq';
const CONFIG  = 'dev';

export async function storeSecret(
  key: string,
  value: string
): Promise<string> {
  const secretName = key.toUpperCase().replace(/[^A-Z0-9_]/g, '_');

  await doppler.secrets.update({
    project: PROJECT,
    config: CONFIG,
    secrets: { [secretName]: value }
  });

  console.log(`[VAULT] Stored secret: ${secretName}`);
  return secretName;
}

export async function getSecret(secretName: string): Promise<string | null> {
  try {
    const response = await doppler.secrets.get(PROJECT, CONFIG, secretName);
    return (response as any).value?.raw ?? null;
  } catch (err) {
    console.error(`[VAULT] Failed to retrieve secret ${secretName}:`, err);
    return null;
  }
}

export async function deleteSecret(secretName: string): Promise<void> {
  try {
    await doppler.secrets.delete(PROJECT, CONFIG, secretName);
    console.log(`[VAULT] Deleted secret: ${secretName}`);
  } catch (err) {
    console.error(`[VAULT] Failed to delete secret ${secretName}:`, err);
  }
}

export function buildSecretKey(type: string, userId: string): string {
  return `${type.toUpperCase()}_${userId.toUpperCase().replace(/-/g, '_')}`;
}
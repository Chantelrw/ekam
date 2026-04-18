/**
 * github.ts — GitHub Webhook Receiver
 *
 * Processes inbound GitHub webhook events and routes them to the
 * notification system based on urgency classification.
 *
 * Urgency rules:
 * - IMMEDIATE: any failure, production deployment success
 * - DIGEST: passing builds, staging deploys, PRs, pushes
 *
 * Supported events: push · status (CI) · deployment_status · pull_request
 *
 * Pipeline events are stored in PipelineEvent table when a matching
 * RepoConnection exists. Notifications respect per-user preferences.
 */

import { Request, Response } from 'express';
import crypto from 'crypto';
import prisma from '../db/prisma';
import { sendLinqMessage } from './linqClient';
import { queueDigestItem } from '../tools/notifications';

function verifyGithubSignature(req: Request, secret: string): boolean {
  const sig = req.headers['x-hub-signature-256'] as string;
  if (!sig) return false;
  const expected = 'sha256=' + crypto
    .createHmac('sha256', secret)
    .update(JSON.stringify(req.body))
    .digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}

function classifyUrgency(
  event: string,
  status: string,
  branch: string
): 'IMMEDIATE' | 'DIGEST' {
  if (status === 'failure' || status === 'failed' || status === 'error') return 'IMMEDIATE';
  if (branch.match(/^(main|master|release)/)) return 'IMMEDIATE';
  return 'DIGEST';
}

async function notifyRelevantLEs(
  message: string,
  urgency: 'IMMEDIATE' | 'DIGEST',
  detail: string,
  itemType: string
) {
  const les = await prisma.user.findMany({
    where: {
      isActive: true,
      role: { in: ['ADMIN', 'SUPER_HERO', 'TEAM_LEAD', 'MEMBER'] },
    },
    select: { id: true, phone: true, notificationPref: true }
  });

  for (const le of les) {
    if (urgency === 'IMMEDIATE') {
      if (le.notificationPref === 'DIGEST_ONLY') {
        await queueDigestItem(le.id, itemType as any, detail);
      } else {
        await sendLinqMessage(le.phone, message);
      }
    } else {
      if (le.notificationPref !== 'FAILURES_ONLY') {
        await queueDigestItem(le.id, itemType as any, detail);
      }
    }
  }
}

export async function handleGithubWebhook(
  req: Request,
  res: Response
): Promise<void> {
  res.status(200).json({ ok: true });

  const event = req.headers['x-github-event'] as string;
  const payload = req.body;

  console.log(`[GITHUB] Event: ${event}`);

  try {
    const repoFullName = payload.repository?.full_name;

    const repo = repoFullName
      ? await prisma.repoConnection.findUnique({
          where: { provider_repoFullName: { provider: 'GITHUB', repoFullName } }
        })
      : null;

    // ── Push ────────────────────────────────────────────────────────────────
    if (event === 'push') {
      const branch = payload.ref?.replace('refs/heads/', '') ?? 'unknown';
      const author = payload.pusher?.name ?? 'unknown';
      const commits = payload.commits?.length ?? 0;
      const sha = payload.after?.slice(0, 7) ?? '';
      const urgency = classifyUrgency('push', 'success', branch);
      const detail = `${author} pushed ${commits} commit${commits !== 1 ? 's' : ''} to ${branch} (${sha})`;

      console.log(`[GITHUB PUSH] branch: ${branch}, urgency: ${urgency}, author: ${author}`);
      if (repo) {
        await prisma.pipelineEvent.create({
          data: {
            repoId: repo.id,
            eventType: 'PUSH',
            branch,
            status: 'PASSED',
            urgency,
            commitSha: sha,
            commitMsg: payload.commits?.[0]?.message?.slice(0, 100),
            authorName: author,
            rawPayload: payload,
          }
        });
      }

      await notifyRelevantLEs(
        `📦 Push to ${branch}\n${author} — ${commits} commit${commits !== 1 ? 's' : ''}\n${sha}`,
        urgency, detail, 'BUILD_PASSED'
      );
      
    }

    // ── Status / CI result ──────────────────────────────────────────────────
    if (event === 'status') {
      const state = payload.state;
      const branch = payload.branches?.[0]?.name ?? 'unknown';
      const context = payload.context ?? 'CI';
      const sha = payload.sha?.slice(0, 7) ?? '';
      const author = payload.commit?.author?.login ?? 'unknown';
      const urgency = classifyUrgency('status', state, branch);
      const emoji = state === 'success' ? '✅' : state === 'failure' ? '❌' : '⏳';
      const detail = `${context} ${state} on ${branch} (${sha}) by ${author}`;

      if (repo) {
        await prisma.pipelineEvent.create({
          data: {
            repoId: repo.id,
            eventType: 'BUILD',
            branch,
            status: state === 'success' ? 'PASSED' : state === 'failure' ? 'FAILED' : 'PENDING',
            urgency,
            commitSha: sha,
            authorName: author,
            rawPayload: payload,
          }
        });
      }

      await notifyRelevantLEs(
        `${emoji} ${context}\n${state.toUpperCase()} on ${branch}\n${sha} — ${author}`,
        urgency, detail, state === 'success' ? 'BUILD_PASSED' : 'BUILD_PASSED'
      );
    }

    // ── Deployment ──────────────────────────────────────────────────────────
    if (event === 'deployment_status') {
      const state = payload.deployment_status?.state ?? 'unknown';
      const env = payload.deployment?.environment ?? 'unknown';
      const branch = payload.deployment?.ref ?? 'unknown';
      const deployer = payload.deployment?.creator?.login ?? 'unknown';
      const urgency = classifyUrgency('deployment', state, branch);
      const emoji = state === 'success' ? '🚀' : state === 'failure' ? '💥' : '⏳';
      const detail = `Deploy to ${env} ${state} (${branch}) by ${deployer}`;

      if (repo) {
        await prisma.pipelineEvent.create({
          data: {
            repoId: repo.id,
            eventType: 'DEPLOYMENT',
            branch,
            status: state === 'success' ? 'PASSED' : state === 'failure' ? 'FAILED' : 'RUNNING',
            urgency,
            authorName: deployer,
            rawPayload: payload,
          }
        });
      }

      await notifyRelevantLEs(
        `${emoji} Deploy → ${env}\n${state.toUpperCase()} — ${branch}\nby ${deployer}`,
        urgency, detail, state === 'success' ? 'DEPLOY_SUCCEEDED' : 'BUILD_PASSED'
      );
    }

    // ── Pull request ─────────────────────────────────────────────────────────
    if (event === 'pull_request') {
      const action = payload.action;
      const title = payload.pull_request?.title ?? '';
      const author = payload.pull_request?.user?.login ?? 'unknown';
      const branch = payload.pull_request?.head?.ref ?? 'unknown';

      if (['opened', 'closed', 'merged'].includes(action)) {
        const detail = `PR ${action}: "${title}" by ${author} (${branch})`;
        await notifyRelevantLEs(
          `🔀 PR ${action}\n"${title}"\n${author} — ${branch}`,
          'DIGEST', detail, 'BUILD_PASSED'
        );
      }
    }

  } catch (err) {
    console.error('[GITHUB] Error processing webhook:', err);
  }
}
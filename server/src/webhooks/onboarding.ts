/**
 * onboarding.ts — New User Registration Flow
 *
 * Handles the guided onboarding conversation for first-time users.
 *
 * Priority order:
 * 1. Known user (name !== phone) — skip entirely, go to Claude
 * 2. Invite token detected in message — register with invite role/team
 * 3. Invited name step — collect name after invite registration
 * 4. No invite — treat as customer, ask for name
 * 5. Customer name step — save name, complete customer onboarding
 */

import prisma from '../db/prisma';
import { sendLinqMessage } from './linqClient';

async function notifyOnboarding(
  newUser: { name: string; role: string; team: string | null }
): Promise<void> {
  const { sendLinqMessage } = await import('./linqClient');

  if (newUser.role === 'TEAM_LEAD' || newUser.role === 'SUPER_HERO') {
    // Notify all admins
    const admins = await prisma.user.findMany({
      where: { role: 'ADMIN', isActive: true },
      select: { phone: true }
    });

    const roleLabel = newUser.role === 'SUPER_HERO' ? 'Super Hero' : 'Team Lead';
    const msg = `👤 New ${roleLabel} onboarded — ${newUser.name}${newUser.team ? ` (${newUser.team} team)` : ''}.`;

    for (const admin of admins) {
      await sendLinqMessage(admin.phone, msg);
    }
  }

  if (newUser.role === 'MEMBER') {
    // Notify their team lead
    if (!newUser.team) return;

    const leads = await prisma.user.findMany({
      where: { role: 'TEAM_LEAD', team: newUser.team, isActive: true },
      select: { phone: true }
    });

    const msg = `👤 New member joined your team — ${newUser.name} (${newUser.team}).`;

    for (const lead of leads) {
      await sendLinqMessage(lead.phone, msg);
    }
  }
}

export async function handleOnboarding(
  user: any,
  session: any,
  from: string,
  text: string
): Promise<boolean> {
  const draft = (session.draft as any) ?? {};

  // ── Known user — skip onboarding ─────────────────────────────────────
  if (user.name !== from && session.state === 'IDLE' && !draft.onboardingStep) {
    return false;
  }

  // ── Notify admin about user onboarding ─────────────────────────────────────
  if (draft.onboardingStep === 'invited_name') {
    const name = text.trim();

    await prisma.user.update({
      where: { id: user.id },
      data: { name }
    });

    await prisma.session.update({
      where: { userId: user.id },
      data: { draft: {} as any }
    });

    const roleLabel = draft.inviteRole === 'SUPER_HERO' ? 'super hero' :
                      draft.inviteRole === 'TEAM_LEAD'  ? 'team lead'  : 'member';

    // Notify admins or team lead
    await notifyOnboarding({
      name,
      role: draft.inviteRole,
      team: draft.inviteTeam ?? null,
    });

    await sendLinqMessage(from,
      `Nice to meet you, ${name}! You're all set as a ${roleLabel}${draft.inviteTeam ? ` on the ${draft.inviteTeam} team` : ''}.\n\nText "help" to see what I can do.`
    );
    return true;
  }

  // ── Detect invite token in message ────────────────────────────────────
  const inviteMatch = text.match(/invite:([a-f0-9-]{36})/i);
  if (inviteMatch) {
    const token = inviteMatch[1];
    const invite = await prisma.inviteToken.findUnique({ where: { token } });

    if (!invite) {
      await sendLinqMessage(from, `That invite link isn't valid. Ask your admin for a new one.`);
      return true;
    }

    if (invite.used) {
      await sendLinqMessage(from, `This invite link has already been used. Ask your admin for a new one.`);
      return true;
    }

    if (new Date() > invite.expiresAt) {
      await sendLinqMessage(from, `This invite link has expired. Ask your admin for a new one.`);
      return true;
    }

    // Register the user with the invite role + team
    await prisma.user.update({
      where: { id: user.id },
      data: {
        role: invite.role as any,
        team: invite.team ?? undefined,
      }
    });

    // Mark invite as used
    await prisma.inviteToken.update({
      where: { token },
      data: { used: true, usedByPhone: from }
    });

    // Move to name collection step
    await prisma.session.update({
      where: { userId: user.id },
      data: {
        draft: {
          onboardingStep: 'invited_name',
          inviteRole: invite.role,
          inviteTeam: invite.team,
        } as any
      }
    });


    await sendLinqMessage(from, `Welcome to the Linq team! 🎉\n\nWhat's your name?`);
    return true;
  }

  // ── Invited user — name step ──────────────────────────────────────────
  if (draft.onboardingStep === 'invited_name') {
    const name = text.trim();

    await prisma.user.update({
      where: { id: user.id },
      data: { name }
    });

    await prisma.session.update({
      where: { userId: user.id },
      data: { draft: {} as any }
    });

    const roleLabel = draft.inviteRole === 'SUPER_HERO' ? 'super hero' :
                      draft.inviteRole === 'TEAM_LEAD'  ? 'team lead'  : 'member';

    await sendLinqMessage(from,
      `Nice to meet you, ${name}! You're all set as a ${roleLabel}${draft.inviteTeam ? ` on the ${draft.inviteTeam} team` : ''}.\n\nText "help" to see what I can do.`
    );
    return true;
  }

  // ── No invite — new unknown user → customer ───────────────────────────
  if (user.name === from && session.state === 'IDLE' && !draft.onboardingStep) {
    await prisma.user.update({
      where: { id: user.id },
      data: { role: 'CUSTOMER_SANDBOX' as any }
    });

    await prisma.session.update({
      where: { userId: user.id },
      data: { draft: { onboardingStep: 'customer_name' } as any }
    });

    await sendLinqMessage(from,
      `👋 Hi! I'm Ekam, the Linq support agent.\n\nWhat's your name or company name?`
    );
    return true;
  }

  // ── Customer name step ────────────────────────────────────────────────
  if (draft.onboardingStep === 'customer_name') {
    const name = text.trim();

    await prisma.user.update({
      where: { id: user.id },
      data: { name }
    });

    await prisma.session.update({
      where: { userId: user.id },
      data: { draft: {} as any }
    });

    await sendLinqMessage(from,
      `Nice to meet you, ${name}! 👋\n\nYou can:\n• Create a support ticket\n• Ask about your integration\n• Request to speak with someone\n\nWhat do you need help with?`
    );
    return true;
  }

  return false;
}
/**
 * confirmation.ts — Destructive Action Confirmation Gate
 *
 * Intercepts destructive Claude tool calls and requires explicit
 * user confirmation before executing.
 *
 * Gated actions: delete_task · set_maintenance · create_escalation
 *                update_le_role · deactivate_le · deactivate_customer
 *
 * Flow:
 * 1. Claude decides to call a destructive tool
 * 2. Instead of executing, Ekam asks "are you sure?"
 * 3. Pending action is stored in session draft
 * 4. Next message is checked here — yes executes, anything else cancels
 */
import prisma from '../db/prisma';
import { sendLinqMessage } from './linqClient';

export interface PendingAction {
  tool: string
  input: any
  summary: string
}

export async function setPendingConfirmation(
  userId: string,
  action: PendingAction
): Promise<void> {
  await prisma.session.update({
    where: { userId },
    data: {
      state: 'IDLE',
      draft: { pendingConfirmation: action } as any
    }
  });
}

export async function handleConfirmation(
  session: any,
  text: string,
  userId: string,
  userRole: string,
  userName: string,
  from: string,
  service: string
): Promise<boolean> {
  const draft = (session.draft as any) ?? {};
  if (!draft.pendingConfirmation) return false;

  const action = draft.pendingConfirmation as PendingAction;
  const response = text.trim().toLowerCase();

  // Clear the pending action regardless of response
  await prisma.session.update({
    where: { userId },
    data: { draft: {} as any }
  });

  if (['yes', 'y', 'confirm', 'yep', 'yeah', 'do it', 'sure'].includes(response)) {
    // Execute the confirmed action
    const { executeConfirmedAction } = await import('../ai/claude');
    const reply = await executeConfirmedAction(action, userRole, userId, userName);
    await sendLinqMessage(from, reply, service);
  } else {
    await sendLinqMessage(from, `Cancelled. Nothing was changed.`);
  }

  return true;
}

export const DESTRUCTIVE_TOOLS = [
  'delete_task',
  'set_maintenance',
  'create_escalation',
  'update_le_role',
  'deactivate_le',
  'deactivate_customer',
];
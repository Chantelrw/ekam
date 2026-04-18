/**
 * roleGate.ts — Role-Based Access Control
 *
 * Defines the role hierarchy and permission checking for all tool calls.
 * Every tool in the tools/ directory calls requireRole() before executing.
 *
 * Role hierarchy (lowest to highest):
 *   CUSTOMER_SANDBOX → CUSTOMER_PAYING → MEMBER → TEAM_LEAD → SUPER_HERO → ADMIN
 *
 * Important: Claude is never trusted to enforce permissions. Role checks
 * happen in server code, independent of what the LLM decides.
 */

import prisma from '../db/prisma';

// Role hierarchy — higher number = more access
export const ROLE_LEVEL: Record<string, number> = {
  CUSTOMER_SANDBOX: 0,
  CUSTOMER_PAYING: 1,
  MEMBER: 2,
  TEAM_LEAD: 3,
  SUPER_HERO: 4,
  ADMIN: 5,
};

export function hasPermission(
  userRole: string,
  requiredRole: string
): boolean {
  return (ROLE_LEVEL[userRole] ?? -1) >= (ROLE_LEVEL[requiredRole] ?? 999);
}

export async function getRoleFromPhone(
  phone: string
): Promise<string | null> {
  const user = await prisma.user.findUnique({
    where: { phone },
    select: { role: true, isActive: true }
  });

  if (!user || !user.isActive) return null;
  return user.role;
}

// Tool-level permission check
// Call this inside every tool before executing
export function requireRole(
  userRole: string,
  minimumRole: string,
  toolName: string
): { allowed: boolean; message: string } {
  if (!hasPermission(userRole, minimumRole)) {
    return {
      allowed: false,
      message: `You don't have permission to use ${toolName}. Required role: ${minimumRole}.`
    };
  }
  return { allowed: true, message: '' };
}
/**
 * customers.ts — Customer Management Tools
 *
 * Claude tool implementations for Linq customer visibility.
 *
 * Tools: getCustomerStatus · listCustomers · registerCustomer
 *
 * Customer tiers: CUSTOMER_SANDBOX (free/test) · CUSTOMER_PAYING (production)
 * The Customers dashboard view shows conversion rate between tiers.
 */
import prisma from '../db/prisma';
import { requireRole } from '../middleware/roleGate';

export async function getCustomerStatus(
  userRole: string,
  customerId?: string
) {
  const { allowed, message } = requireRole(userRole, 'MEMBER', 'get_customer_status');
  if (!allowed) return { error: message };

  if (customerId) {
    const customer = await prisma.user.findUnique({
      where: { id: customerId },
      select: {
        id: true, name: true, phone: true, role: true,
        createdAt: true, isActive: true,
        createdTickets: {
          select: { id: true, status: true, priority: true },
          orderBy: { createdAt: 'desc' },
          take: 5,
        }
      }
    });
    if (!customer) return { error: 'Customer not found.' };
    return { customer };
  }

  const [sandbox, paying] = await Promise.all([
    prisma.user.count({ where: { role: 'CUSTOMER_SANDBOX', isActive: true } }),
    prisma.user.count({ where: { role: 'CUSTOMER_PAYING', isActive: true } }),
  ]);

  return { sandbox, paying, total: sandbox + paying };
}

export async function listCustomers(
  userRole: string,
  filter: { tier?: string; active?: boolean }
) {
  const { allowed, message } = requireRole(userRole, 'ADMIN', 'list_customers');
  if (!allowed) return { error: message };

  const where: any = {
    role: { in: ['CUSTOMER_SANDBOX', 'CUSTOMER_PAYING'] }
  };

  if (filter.tier === 'sandbox') where.role = 'CUSTOMER_SANDBOX';
  if (filter.tier === 'paying')  where.role = 'CUSTOMER_PAYING';
  if (filter.active !== undefined) where.isActive = filter.active;

  const customers = await prisma.user.findMany({
    where,
    select: {
      id: true, name: true, phone: true,
      role: true, isActive: true, createdAt: true,
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  return { customers };
}

export async function registerCustomer(
  userRole: string,
  userId: string,
  data: { phone: string; name: string; tier: string }
) {
  const { allowed, message } = requireRole(userRole, 'TEAM_LEAD', 'register_customer');
  if (!allowed) return { error: message };

  const existing = await prisma.user.findUnique({ where: { phone: data.phone } });
  if (existing) return { error: `Phone ${data.phone} is already registered.` };

  const role = data.tier === 'paying' ? 'CUSTOMER_PAYING' : 'CUSTOMER_SANDBOX';

  const customer = await prisma.user.create({
    data: {
      phone: data.phone,
      name: data.name,
      role: role as any,
    }
  });

  await prisma.session.create({
    data: { userId: customer.id, state: 'IDLE' }
  });

  await prisma.activityLog.create({
    data: {
      action: 'REGISTERED',
      actorId: userId,
      detail: `${data.name} (${role})`,
    }
  });

  return { customer };
}
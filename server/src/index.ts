/*
 * index.ts — Ekam Server Entry Point
 *
 * Express application setup, middleware configuration, and REST API routes
 * for the dashboard. Mounts webhook handlers, starts the scheduler, and
 * exposes data endpoints for the React frontend.
 *
 * Routes:
 *   POST /webhook              — Linq inbound messages
 *   POST /webhooks/github      — GitHub pipeline events
 *   GET  /api/tasks            — Task board data
 *   GET  /api/servers          — Server health data
 *   GET  /api/tickets          — Support tickets
 *   GET  /api/activity         — Activity feed
 *   GET  /api/stats            — Dashboard stats
 *   GET  /api/users            — Team members
 *   GET  /api/customers/stats  — Customer counts
 */
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { handleLinqWebhook } from './webhooks/linq';
import prisma from './db/prisma';
import { startScheduler } from './jobs/scheduler';
import { handleGithubWebhook } from './webhooks/github';
import path from 'path';
import session from 'express-session';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(session({
  secret: process.env.SESSION_SECRET ?? 'ekam-dev-secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    maxAge: 24 * 60 * 60 * 1000 // 24 hours
  }
}));

app.use(express.static(path.join(__dirname, '../public')));

app.use((req, res, next) => {
  let data = '';
  req.on('data', chunk => { data += chunk; });
  req.on('end', () => {
    (req as any).rawBody = data;
    try {
      req.body = JSON.parse(data);
    } catch {
      req.body = {};
    }
    next();
  });
});

// ── Health ───────────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({ status: 'ok', name: 'Ekam', version: '0.1.0' });
});

// ── Linq inbound webhook ─────────────────────────────────────────────────────
app.post('/webhook', handleLinqWebhook);

app.get('/api/rate-limit', (req, res) => {
  const { getRateLimitStatus } = require('./webhooks/linqClient');
  res.json(getRateLimitStatus());
});


// ── Customer endpoint ─────────────────────────────────────────────────
app.get('/api/customers', async (req, res) => {
  const customers = await prisma.user.findMany({
    where: {
      role: { in: ['CUSTOMER_SANDBOX', 'CUSTOMER_PAYING'] },
      isActive: true,
    },
    select: {
      id: true,
      name: true,
      phone: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'desc' }
  });
  res.json(customers);
});

// ── GitHub webhook ─────────────────────────────────────────────────
app.post('/webhooks/github', handleGithubWebhook);

app.get('/api/repos', async (req, res) => {
  const repos = await prisma.repoConnection.findMany({
    where: { isActive: true },
    include: {
      connectedBy: { select: { name: true, team: true } }
    },
    orderBy: { createdAt: 'desc' }
  });
  res.json(repos);
});

app.get('/connect/github', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/connect-github.html'));
});

app.post('/api/connect/github', async (req, res) => {
  const { userId, token, repoFullName, branches, events } = req.body;

  if (!userId || !token || !repoFullName) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    const [owner, repo] = repoFullName.split('/');
    const verify = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github.v3+json' }
    });

    if (!verify.ok) {
      return res.status(400).json({ error: 'Invalid token or repo not accessible' });
    }

    const { storeSecret, buildSecretKey } = await import('./secrets/vault');
    const secretKey = buildSecretKey('GITHUB_TOKEN', userId);
    const tokenRef = await storeSecret(secretKey, token);

    const branchList = branches ? branches.split(',').map((b: string) => b.trim()) : ['main'];
    const eventList  = events   ? events.split(',').map((e: string) => e.trim())  : ['push', 'pull_request', 'deployment'];

    const existing = await prisma.repoConnection.findFirst({
      where: { repoFullName, provider: 'GITHUB' }
    });

    if (existing) {
      await prisma.repoConnection.update({
        where: { id: existing.id },
        data: { tokenRef, branchFilter: branchList, eventTypes: eventList, isActive: true }
      });
    } else {
      await prisma.repoConnection.create({
        data: {
          provider: 'GITHUB',
          repoFullName,
          branchFilter: branchList,
          eventTypes: eventList,
          tokenRef,
          connectedById: userId,
        }
      });
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (user) {
      const { sendLinqMessage } = await import('./webhooks/linqClient');
      await sendLinqMessage(user.phone, `✅ ${repoFullName} connected to Ekam. Tracking ${branchList.join(', ')} for ${eventList.join(', ')} events.`);
    }

    res.json({ ok: true, repo: repoFullName });
  } catch (err) {
    console.error('[CONNECT GITHUB]', err);
    res.status(500).json({ error: 'Failed to connect repo' });
  }
});

// ── Invite system ─────────────────────────────────────────────────────────────
app.get('/join/:token', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/join.html'));
});

app.get('/api/invite/:token', async (req, res) => {
  const { token } = req.params;

  const invite = await prisma.inviteToken.findUnique({ where: { token } });

  if (!invite) return res.status(404).json({ error: 'Invite link not found.' });
  if (invite.used) return res.status(410).json({ error: 'This invite link has already been used.' });
  if (new Date() > invite.expiresAt) return res.status(410).json({ error: 'This invite link has expired.' });

  res.json({
    role: invite.role,
    team: invite.team,
    expiresAt: invite.expiresAt,
    linqNumber: process.env.LINQ_FROM_NUMBER,
  });
});

// ── Dashboard REST API ───────────────────────────────────────────────────────
app.get('/api/tasks', async (req, res) => {
  const { userId, role, team, filter } = req.query;

  let where: any = {};

  if (filter === 'mine') {
    // Everyone — just my tasks
    where = {
      OR: [
        { assigneeId: userId },
        { createdById: userId },
      ]
    };
  } else if (role === 'MEMBER') {
    // Members always only see their own
    where = {
      OR: [
        { assigneeId: userId },
        { createdById: userId },
      ]
    };
  } else if (role === 'TEAM_LEAD' && team) {
    // Team lead sees their team
    where = {
      OR: [
        { assignee: { team: team as string } },
        { createdBy: { team: team as string } },
      ]
    };
  }
  // SUPER_HERO and ADMIN with filter=team — no where clause, see everything

  const tasks = await prisma.task.findMany({
    where,
    include: { assignee: { select: { name: true } } },
    orderBy: { createdAt: 'desc' }
  });
  res.json(tasks);
});

app.patch('/api/tasks/:id', async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  const task = await prisma.task.update({
    where: { id: parseInt(id) },
    data: { status }
  });
  res.json(task);
});

app.get('/api/activity', async (req, res) => {
  const activity = await prisma.activityLog.findMany({
    include: { actor: { select: { name: true } } },
    orderBy: { createdAt: 'desc' },
    take: 50
  });
  res.json(activity);
});

app.get('/api/servers', async (req, res) => {
  const servers = await prisma.server.findMany({
    include: {
      assignee: { select: { name: true } },
      incidents: { where: { resolvedAt: null }, take: 1 }
    },
    orderBy: { name: 'asc' }
  });
  res.json(servers);
});

app.get('/api/tickets', async (req, res) => {
  const tickets = await prisma.ticket.findMany({
    include: {
      assignee: { select: { name: true } },
      createdBy: { select: { name: true } },
      messages: {
        orderBy: { createdAt: 'asc' }
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  res.json(tickets);
});

app.get('/api/customers/stats', async (req, res) => {
  const [sandbox, paying] = await Promise.all([
    prisma.user.count({ where: { role: 'CUSTOMER_SANDBOX', isActive: true } }),
    prisma.user.count({ where: { role: 'CUSTOMER_PAYING', isActive: true } }),
  ]);
  res.json({ sandbox, paying, total: sandbox + paying });
});

app.get('/api/stats', async (req, res) => {
  const [tasks, tickets, servers, customers] = await Promise.all([
    prisma.task.groupBy({ by: ['status'], _count: true }),
    prisma.ticket.groupBy({ by: ['status'], _count: true }),
    prisma.server.groupBy({ by: ['status'], _count: true }),
    prisma.user.count({ where: { role: { in: ['CUSTOMER_SANDBOX', 'CUSTOMER_PAYING'] }, isActive: true } }),
  ]);
  res.json({ tasks, tickets, servers, customers });
});

app.get('/api/users', async (req, res) => {
  const { team, role } = req.query;
  const where: any = {
    role: { in: ['ADMIN', 'SUPER_HERO', 'TEAM_LEAD', 'MEMBER'] },
    isActive: true,
  };
  if (team) where.team = team;
  if (role) where.role = role;

  const users = await prisma.user.findMany({
    where,
    select: {
      id: true,
      name: true,
      phone: true,
      role: true,
      subRole: true,
      team: true,
      createdAt: true,
      assignedTasks: {
        select: { id: true, title: true, status: true, updatedAt: true },
        orderBy: { updatedAt: 'desc' },
        take: 5,
      },
      activityLog: {
        select: { action: true, detail: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 3,
      },
    },
    orderBy: { createdAt: 'asc' }
  });
  res.json(users);
});

// ── Digest (dev/testing) ──────────────────────────────────────────────────────
app.post('/api/digest/seed', async (req, res) => {
  const { queueDigestItem } = await import('./tools/notifications');
  const user = await prisma.user.findFirst({ where: { phone: '+12055550001' } });
  if (!user) return res.json({ error: 'user not found' });

  await queueDigestItem(user.id, 'BUILD_PASSED',    'api-gateway main branch build passed in 2m 14s');
  await queueDigestItem(user.id, 'DEPLOY_SUCCEEDED','worker-staging deployed successfully to staging');
  await queueDigestItem(user.id, 'TEST_PASSED',     'integration test suite passed — 142 tests in 38s');
  await queueDigestItem(user.id, 'BUILD_PASSED',    'auth-service feature/oauth-refresh build passed');

  res.json({ ok: true, message: '4 digest items queued' });
});

app.post('/api/digest/trigger', async (req, res) => {
  res.json({ ok: true, message: 'Digest triggered' });
  const { triggerDigestNow } = await import('./jobs/scheduler');
  await triggerDigestNow();
});

// ── Auth ─────────────────────────────────────────────────────────────────────
app.post('/api/auth/login', async (req, res) => {
  let { phone } = req.body;
  if (!phone) return res.status(400).json({ error: 'Phone number required' });

  // Normalise to E.164
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) {
    phone = '+' + digits;
  } else if (digits.length === 10) {
    phone = '+1' + digits;
  } else {
    phone = '+' + digits;
  }

  const user = await prisma.user.findUnique({
    where: { phone },
    select: { id: true, name: true, role: true, phone: true, team: true }
  });

  if (!user) return res.status(401).json({ error: 'Phone number not recognised. Are you a Linq team member?' });

  const allowedRoles = ['MEMBER', 'TEAM_LEAD', 'SUPER_HERO', 'ADMIN'];
  if (!allowedRoles.includes(user.role)) {
    return res.status(401).json({ error: 'Access restricted to Linq team members.' });
  }

  (req.session as any).userId = user.id;
  (req.session as any).phone  = user.phone;
  (req.session as any).role   = user.role;
  (req.session as any).name   = user.name;
  (req.session as any).team   = user.team; 

  res.json({ ok: true, user: { name: user.name, role: user.role, team: user.team, id: user.id } });
});

app.post('/api/auth/logout', (req, res) => {
  req.session.destroy(() => {
    res.json({ ok: true });
  });
});

app.get('/api/auth/me', (req, res) => {
  const session = req.session as any;
  if (!session.userId) return res.status(401).json({ error: 'Not authenticated' });
  res.json({ 
    id: session.userId,
    name: session.name, 
    role: session.role, 
    phone: session.phone,
    team: session.team,
  });
});

// ── Serve React client ────────────────────────────────────────────────────────
const clientDist = path.join(__dirname, '../../client/dist');
app.use(express.static(clientDist));


app.get('/{*splat}', (req, res) => {
  res.sendFile(path.join(clientDist, 'index.html'));
});

// ── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`Ekam server running on port ${PORT}`);
  startScheduler();
});

export default app;
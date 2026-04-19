/**
 * claude.ts — AI Brain
 *
 * Anthropic Claude integration with tool calling. Handles the full agentic
 * loop — receives a user message, calls tools as needed, and returns a
 * natural language reply.
 *
 * Key responsibilities:
 * - Defines all 25+ tool schemas passed to Claude
 * - Executes tool calls against the appropriate tool modules
 * - Manages conversation history (memory) per user
 * - Enforces confirmation gates for destructive actions
 * - Detects and breaks conversation loops
 *
 * Security: Claude never sees raw secrets. The secret interceptor in
 * linq.ts strips credentials before they reach this module.
 */

import Anthropic from '@anthropic-ai/sdk';
import { createTask, updateTaskStatus, assignTask, getTasks, deleteTask } from '../tools/tasks';
import { getServerStatus, getIncidents, registerServer, setMaintenance } from '../tools/servers';
import { createTicket, getTicket, getOpenTickets, updateTicket, createEscalation } from '../tools/tickets';
import { getCustomerStatus, listCustomers, registerCustomer } from '../tools/customers';
import { setNotificationPref, getNotificationPref } from '../tools/notifications';
import { updateLeRole } from '../tools/users';
import { setPendingConfirmation, DESTRUCTIVE_TOOLS, PendingAction } from '../webhooks/confirmation';
import { getRepoActivity, getRepoPullRequests, getRepoBranches } from '../tools/repos';
import { requireRole } from '../middleware/roleGate';

import prisma from '../db/prisma';

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// Tool definitions passed to Claude
const TOOLS: Anthropic.Tool[] = [
  {
    name: 'create_task',
    description: 'Creates a new task on the Ekam board.',
    input_schema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'The task title' },
        assignee_name: { type: 'string', description: 'Name of the person to assign to (optional)' }
      },
      required: ['title']
    }
  },
  {
    name: 'update_task_status',
    description: 'Moves a task to a different status. Use when someone says they started, finished, or reopened a task.',
    input_schema: {
      type: 'object',
      properties: {
        task_id: { type: 'number', description: 'The task ID number' },
        status: { type: 'string', enum: ['TODO', 'WIP', 'DONE'], description: 'The new status' }
      },
      required: ['task_id', 'status']
    }
  },
  {
    name: 'assign_task',
    description: 'Assigns a task to a team member by name.',
    input_schema: {
      type: 'object',
      properties: {
        task_id: { type: 'number', description: 'The task ID number' },
        assignee_name: { type: 'string', description: 'Name of the person to assign to' }
      },
      required: ['task_id', 'assignee_name']
    }
  },
  {
    name: 'get_tasks',
    description: 'Retrieves tasks. Use when someone asks what tasks exist, what they are working on, or wants to see the board.',
    input_schema: {
      type: 'object',
      properties: {
        assignee_name: { type: 'string', description: 'Filter by assignee name' },
        status: { type: 'string', enum: ['TODO', 'WIP', 'DONE'], description: 'Filter by status' },
        mine: { type: 'boolean', description: 'If true, return only the calling user tasks' }
      }
    }
  },
  {
    name: 'delete_task',
    description: 'Permanently deletes a task. Requires team_lead role.',
    input_schema: {
      type: 'object',
      properties: {
        task_id: { type: 'number', description: 'The task ID to delete' }
      },
      required: ['task_id']
    }
  },
  {
    name: 'get_server_status',
    description: 'Returns status, uptime, and health for one or all servers. Use when someone asks if a server is up, down, or how things look.',
    input_schema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Server name filter (optional)' },
        env:  { type: 'string', enum: ['prod', 'staging', 'dev'], description: 'Environment filter (optional)' }
      }
    }
  },
  {
    name: 'get_incidents',
    description: 'Returns open or resolved incidents. Use when someone asks about outages, problems, or incident history.',
    input_schema: {
      type: 'object',
      properties: {
        resolved: { type: 'boolean', description: 'true = resolved, false = open only' },
        since:    { type: 'string', description: 'ISO date string to filter from' }
      }
    }
  },
  {
    name: 'register_server',
    description: 'Registers a new server for monitoring. Requires team_lead role.',
    input_schema: {
      type: 'object',
      properties: {
        name:          { type: 'string', description: 'Server name e.g. api-gateway-prod' },
        host:          { type: 'string', description: 'Hostname or IP' },
        env:           { type: 'string', enum: ['prod', 'staging', 'dev'] },
        assignee_name: { type: 'string', description: 'Name of LE to assign alerts to' }
      },
      required: ['name', 'host', 'env']
    }
  },
  {
    name: 'set_maintenance',
    description: 'Toggles maintenance mode on a server. Admin only.',
    input_schema: {
      type: 'object',
      properties: {
        server_name: { type: 'string', description: 'Server name' },
        enabled:     { type: 'boolean', description: 'true to enable maintenance, false to disable' }
      },
      required: ['server_name', 'enabled']
    }
  },
  {
    name: 'create_ticket',
    description: 'Creates a support ticket. Use when a customer reports an issue or asks for help.',
    input_schema: {
      type: 'object',
      properties: {
        title:       { type: 'string' },
        description: { type: 'string' },
        priority:    { type: 'string', enum: ['low', 'medium', 'high', 'critical'] }
      },
      required: ['title', 'description']
    }
  },
  {
    name: 'get_ticket',
    description: 'Returns full detail on a specific ticket including message history.',
    input_schema: {
      type: 'object',
      properties: {
        ticket_id: { type: 'number', description: 'Ticket ID' }
      },
      required: ['ticket_id']
    }
  },
  {
    name: 'update_ticket',
    description: 'Updates a ticket status or adds a note. Use when someone wants to close, reopen, or comment on a ticket.',
    input_schema: {
      type: 'object',
      properties: {
        ticket_id: { type: 'number', description: 'Ticket ID' },
        status: { type: 'string', enum: ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'], description: 'New status' },
        note: { type: 'string', description: 'Note to add to the ticket' }
      },
      required: ['ticket_id']
    }
  },
  {
    name: 'get_open_tickets',
    description: 'Returns open support tickets. Requires team_lead role.',
    input_schema: {
      type: 'object',
      properties: {
        assignee_name: { type: 'string' },
        priority:      { type: 'string', enum: ['low', 'medium', 'high', 'critical'] }
      }
    }
  },
  {
    name: 'create_escalation',
    description: 'Escalates a ticket to a super_hero and notifies relevant people. Use when a customer requests human help or issue is unresolved.',
    input_schema: {
      type: 'object',
      properties: {
        ticket_id: { type: 'number' },
        summary:   { type: 'string', description: 'Summary of the issue and solutions tried' }
      },
      required: ['ticket_id', 'summary']
    }
  },
  {
    name: 'get_customer_status',
    description: 'Returns customer counts (sandbox vs paying) or detail on a specific customer.',
    input_schema: {
      type: 'object',
      properties: {
        customer_id: { type: 'string', description: 'Specific customer ID (optional — omit for overall counts)' }
      }
    }
  },
  {
    name: 'register_customer',
    description: 'Registers a new customer with a phone number, name, and tier. Use when someone wants to onboard a new customer.',
    input_schema: {
      type: 'object',
      properties: {
        phone: { type: 'string', description: 'Customer phone in E.164 format' },
        name:  { type: 'string', description: 'Customer name or company name' },
        tier:  { type: 'string', enum: ['sandbox', 'paying'], description: 'Customer tier' }
      },
      required: ['phone', 'name', 'tier']
    }
  },
  {
    name: 'list_customers',
    description: 'Lists all customers with optional tier and active filters. Admin only.',
    input_schema: {
      type: 'object',
      properties: {
        tier:   { type: 'string', enum: ['sandbox', 'paying'], description: 'Filter by tier' },
        active: { type: 'boolean', description: 'Filter by active status' }
      }
    }
  },
  {
    name: 'set_notification_pref',
    description: 'Sets the notification preference for the user. Use when someone says they only want failure alerts, digest only, or want all notifications.',
    input_schema: {
      type: 'object',
      properties: {
        preference: {
          type: 'string',
          enum: ['all', 'failures_only', 'digest_only'],
          description: 'all = everything immediately, failures_only = only failures, digest_only = one EOD summary'
        }
      },
      required: ['preference']
    }
  },
  {
    name: 'get_notification_pref',
    description: 'Returns the current notification preference for the user.',
    input_schema: {
      type: 'object',
      properties: {}
    }
  },
  {
    name: 'update_le_role',
    description: 'Updates the role of a Linq employee. Admin only. Use when an admin wants to promote or change someone\'s role.',
    input_schema: {
      type: 'object',
      properties: {
        name_or_phone: { type: 'string', description: 'Name or phone number of the LE' },
        role: {
          type: 'string',
          enum: ['MEMBER', 'TEAM_LEAD', 'SUPER_HERO', 'ADMIN'],
          description: 'New role to assign'
        },
        sub_role: {
          type: 'string',
          enum: ['DEVELOPER', 'ANALYST', 'TESTER', 'DEBUGGER', 'SOLVER'],
          description: 'Optional sub-role to assign'
        }
      },
      required: ['name_or_phone', 'role']
    }
  },
  {
    name: 'get_counts',
    description: 'Returns a summary of counts — tasks by status, open tickets, server health, team size, customer numbers. Available to everyone.',
    input_schema: {
      type: 'object',
      properties: {}
    }
  },
  {
    name: 'register_github_repo',
    description: 'Registers a GitHub repository for pipeline tracking. Call this after collecting repo name, branch filter, and event types from the user.',
    input_schema: {
      type: 'object',
      properties: {
        repo_full_name:  { type: 'string', description: 'Repo in format owner/repo e.g. linq-team/api' },
        branch_filter:   { type: 'array', items: { type: 'string' }, description: 'Branch patterns to track e.g. ["main", "release/*"]' },
        event_types:     { type: 'array', items: { type: 'string' }, description: 'Events to track: push, pull_request, deployment, or all' },
        token_ref:       { type: 'string', description: 'Reference ID of the stored GitHub token from Doppler' }
      },
      required: ['repo_full_name', 'branch_filter', 'event_types']
    }
  },
  {
    name: 'register_gitlab_repo',
    description: 'Registers a GitLab repository for pipeline tracking.',
    input_schema: {
      type: 'object',
      properties: {
        repo_full_name: { type: 'string', description: 'Repo path e.g. mygroup/myrepo' },
        branch_filter:  { type: 'array', items: { type: 'string' }, description: 'Branch patterns to track' },
        event_types:    { type: 'array', items: { type: 'string' }, description: 'Events to track' },
        token_ref:      { type: 'string', description: 'Reference ID of the stored GitLab token' }
      },
      required: ['repo_full_name', 'branch_filter', 'event_types']
    }
  },
  {
    name: 'list_repo_connections',
    description: 'Lists all connected GitHub and GitLab repositories.',
    input_schema: {
      type: 'object',
      properties: {}
    }
  },
  {
    name: 'disconnect_repo',
    description: 'Disconnects a repository from tracking.',
    input_schema: {
      type: 'object',
      properties: {
        repo_full_name: { type: 'string', description: 'Repo to disconnect' }
      },
      required: ['repo_full_name']
    }
  },
  {
    name: 'start_github_connection',
    description: 'Starts the GitHub repo connection flow. Call this when a user wants to connect a GitHub repo. This sets up the flow and asks for the token.',
    input_schema: {
      type: 'object',
      properties: {}
    }
  },
  {
    name: 'get_repo_activity',
    description: 'Fetches latest commits and activity from a connected GitHub repo live via the GitHub API.',
    input_schema: {
      type: 'object',
      properties: {
        repo_full_name: { type: 'string', description: 'Repo name e.g. owner/repo (optional — uses first connected repo if omitted)' }
      }
    }
  },
  {
    name: 'get_repo_pull_requests',
    description: 'Fetches pull requests from a connected GitHub repo.',
    input_schema: {
      type: 'object',
      properties: {
        repo_full_name: { type: 'string', description: 'Repo name (optional)' },
        state: { type: 'string', enum: ['open', 'closed', 'all'], description: 'PR state filter' }
      }
    }
  },
  {
    name: 'get_repo_branches',
    description: 'Lists branches on a connected GitHub repo.',
    input_schema: {
      type: 'object',
      properties: {
        repo_full_name: { type: 'string', description: 'Repo name (optional)' }
      }
    }
  },
  {
    name: 'generate_invite',
    description: 'Generates a one-time invite link for a new team member, team lead, or super hero. Admin only. Check what teams exist first, then generate the link.',
    input_schema: {
      type: 'object',
      properties: {
        role: {
          type: 'string',
          enum: ['MEMBER', 'TEAM_LEAD', 'SUPER_HERO'],
          description: 'Role to assign to the new user'
        },
        team: {
          type: 'string',
          description: 'Team name to assign to. Not required for SUPER_HERO.'
        }
      },
      required: ['role']
    }
  },
  {
    name: 'list_teams',
    description: 'Lists all existing teams in the system. Use this before generating an invite to check what teams exist.',
    input_schema: {
      type: 'object',
      properties: {}
    }
  },
];

// Execute whichever tool Claude decided to call
async function executeTool(
  toolName: string,
  toolInput: any,
  userRole: string,
  userId: string
): Promise<string> {
  switch (toolName) {
    case 'create_task':{
      const created = await createTask(userRole, userId, toolInput.title, toolInput.assignee_name);
      return created.error
        ? created.error
        : `Task #${created.task!.id} created: "${created.task!.title}"`;
    }

    case 'update_task_status':{
      const updated = await updateTaskStatus(userRole, userId, toolInput.task_id, toolInput.status);
      return updated.error
        ? updated.error
        : `Task #${updated.task!.id} moved to ${updated.task!.status}`;
    }

    case 'assign_task':{
      const assigned = await assignTask(userRole, userId, toolInput.task_id, toolInput.assignee_name);
      return assigned.error
        ? assigned.error
        : `Task #${assigned.task!.id} assigned`;
    }

    case 'get_tasks':{
      const result = await getTasks(userRole, userId, {
        assigneeName: toolInput.assignee_name,
        status: toolInput.status,
        mine: toolInput.mine,
      });
      if (result.error) return result.error;
      if (!result.tasks!.length) return 'No tasks found.';
      return result.tasks!
        .map(t => `#${t.id} [${t.status}] ${t.title}${t.assignee ? ` → ${t.assignee.name}` : ''}`)
        .join('\n');
    }

    case 'delete_task':{
      const deleted = await deleteTask(userRole, userId, toolInput.task_id);
      return deleted.error ? deleted.error : `Deleted: "${deleted.deleted}"`;
    }

    case 'get_server_status': {
      const r = await getServerStatus(userRole, { name: toolInput.name, env: toolInput.env });
      if (r.error) return r.error;
      if (!r.servers!.length) return 'No servers found.';
      return r.servers!.map(s =>
        `${s.name} [${s.env}] — ${s.status}${s.assignee ? ` (${s.assignee.name})` : ''}${s.incidents.length ? ' ⚠️ active incident' : ''}`
      ).join('\n');
    }

    case 'get_incidents': {
      const r = await getIncidents(userRole, { resolved: toolInput.resolved, since: toolInput.since });
      if (r.error) return r.error;
      if (!r.incidents!.length) return 'No incidents found.';
      return r.incidents!.map(i =>
        `#${i.id} ${i.server.name} — ${i.description} (${i.resolvedAt ? 'resolved' : 'open'})`
      ).join('\n');
    }

    case 'register_server': {
      const r = await registerServer(userRole, userId, {
        name: toolInput.name,
        host: toolInput.host,
        env: toolInput.env,
        assigneeName: toolInput.assignee_name,
      });
      return r.error ?? `Server "${r.server!.name}" registered in ${r.server!.env}.`;
    }

    case 'set_maintenance': {
      const r = await setMaintenance(userRole, userId, toolInput.server_name, toolInput.enabled);
      return r.error ?? `${toolInput.server_name} maintenance mode ${toolInput.enabled ? 'enabled' : 'disabled'}.`;
    }

    case 'create_ticket': {
      const r = await createTicket(userRole, userId, {
        title: toolInput.title,
        description: toolInput.description,
        priority: toolInput.priority,
      });
      return r.error ?? `Ticket #${r.ticket!.id} created: "${r.ticket!.title}"`;
    }

    case 'get_ticket': {
      const r = await getTicket(userRole, toolInput.ticket_id);
      if (r.error) return r.error;
      const t = r.ticket!;
      return `Ticket #${t.id}: ${t.title}\nStatus: ${t.status} | Priority: ${t.priority}\nCreated by: ${t.createdBy.name}\n${t.messages.length} messages in thread`;
    }

    case 'update_ticket': {
      const r = await updateTicket(userRole, userId, toolInput.ticket_id, {
        status: toolInput.status,
        note: toolInput.note,
      });
      return r.error ?? `Ticket #${toolInput.ticket_id} updated.`;
    }

    case 'get_open_tickets': {
      const r = await getOpenTickets(userRole, {
        assigneeName: toolInput.assignee_name,
        priority: toolInput.priority,
      });
      if (r.error) return r.error;
      if (!r.tickets!.length) return 'No open tickets.';
      return r.tickets!.map(t =>
        `#${t.id} [${t.priority}] ${t.title} — ${t.status}${t.assignee ? ` (${t.assignee.name})` : ''}`
      ).join('\n');
    }

    case 'create_escalation': {
      const r = await createEscalation(userRole, userId, toolInput.ticket_id, toolInput.summary);
      return r.error ?? `Ticket #${toolInput.ticket_id} escalated. Notified: ${(r.notified as string[]).join(', ') || 'no super_hero available'}`;
    }

    case 'get_customer_status': {
      const r = await getCustomerStatus(userRole, toolInput.customer_id);
      if (r.error) return r.error;
      if ('sandbox' in r) return `Customers — Sandbox: ${r.sandbox}, Paying: ${r.paying}, Total: ${r.total}`;
      return `${r.customer!.name} (${r.customer!.role}) — ${r.customer!.isActive ? 'active' : 'inactive'}`;
    }

    case 'register_customer': {
      const r = await registerCustomer(userRole, userId, {
        phone: toolInput.phone,
        name: toolInput.name,
        tier: toolInput.tier,
      });
      return r.error ?? `Customer "${r.customer!.name}" registered as ${toolInput.tier}.`;
    }

    case 'list_customers': {
      const r = await listCustomers(userRole, {
        tier: toolInput.tier,
        active: toolInput.active,
      });
      if (r.error) return r.error;
      if (!r.customers!.length) return 'No customers found.';
      return r.customers!.map(c =>
        `${c.name} (${c.role}) — ${c.isActive ? 'active' : 'inactive'} since ${new Date(c.createdAt).toLocaleDateString()}`
      ).join('\n');
    }

    case 'set_notification_pref': {
      const r = await setNotificationPref(userRole, userId, toolInput.preference);
      return r.error ?? `Notification preference set to: ${r.pref}`;
    }

    case 'get_notification_pref': {
      const r = await getNotificationPref(userRole, userId);
      return r.error ?? `Your current notification preference is: ${r.pref}`;
    }
    
    case 'update_le_role': {
      const r = await updateLeRole(
        userRole, userId,
        toolInput.name_or_phone,
        toolInput.role,
        toolInput.sub_role
      );
      return r.error ?? `${r.user!.name} is now ${r.user!.role}${r.user!.subRole ? ` (${r.user!.subRole})` : ''}.`;
    }
    
    case 'get_counts': {
      const [tasks, tickets, servers, teamSize, customers] = await Promise.all([
        prisma.task.groupBy({ by: ['status'], _count: true }),
        prisma.ticket.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS', 'ESCALATED'] } } }),
        prisma.server.groupBy({ by: ['status'], _count: true }),
        prisma.user.count({ where: { role: { in: ['ADMIN', 'SUPER_HERO', 'TEAM_LEAD', 'MEMBER'] }, isActive: true } }),
        prisma.user.count({ where: { role: { in: ['CUSTOMER_SANDBOX', 'CUSTOMER_PAYING'] }, isActive: true } }),
      ]);

      const taskSummary = tasks.map(t => `${t.status}: ${t._count}`).join(', ');
      const serverSummary = servers.map(s => `${s.status}: ${s._count}`).join(', ');

      return `Tasks — ${taskSummary}\nOpen tickets — ${tickets}\nServers — ${serverSummary}\nTeam size — ${teamSize}\nCustomers — ${customers}`;
    }

    case 'register_github_repo': {
      const session = await prisma.session.findUnique({ where: { userId } });
      const draft = (session?.draft as any) ?? {};
      const tokenRef = toolInput.token_ref ?? draft.secretRef;

      if (!tokenRef) {
        return 'No GitHub token found. Please share your GitHub personal access token first.';
      }

      const existing = await prisma.repoConnection.findUnique({
        where: { provider_repoFullName: { provider: 'GITHUB', repoFullName: toolInput.repo_full_name } }
      });
      if (existing) return `${toolInput.repo_full_name} is already connected.`;

      await prisma.repoConnection.create({
        data: {
          provider: 'GITHUB',
          repoFullName: toolInput.repo_full_name,
          branchFilter: toolInput.branch_filter,
          eventTypes: toolInput.event_types,
          tokenRef,
          connectedById: userId,
        }
      });

      return `✅ ${toolInput.repo_full_name} connected. I'll track ${toolInput.branch_filter.join(', ')} branches for ${toolInput.event_types.join(', ')} events.`;
    }

    case 'register_github_repo': {
      const session = await prisma.session.findUnique({ where: { userId } });
      const draft = (session?.draft as any) ?? {};
      
      // Always get token from session draft — never trust Claude to pass it
      const tokenRef = draft.secretRef;

      console.log('[REPO] draft:', JSON.stringify(draft));
      console.log('[REPO] tokenRef:', tokenRef);

      if (!tokenRef) {
        return 'No GitHub token found. Please share your GitHub personal access token first — it will be stored securely.';
      }

      const existing = await prisma.repoConnection.findUnique({
        where: { provider_repoFullName: { provider: 'GITHUB', repoFullName: toolInput.repo_full_name } }
      });
      if (existing) return `${toolInput.repo_full_name} is already connected.`;

      await prisma.repoConnection.create({
        data: {
          provider: 'GITHUB',
          repoFullName: toolInput.repo_full_name,
          branchFilter: toolInput.branch_filter,
          eventTypes: toolInput.event_types,
          tokenRef,
          connectedById: userId,
        }
      });

      // Clear the token ref from session draft after use
      await prisma.session.update({
        where: { userId },
        data: { draft: {} as any }
      });

      return `✅ ${toolInput.repo_full_name} connected. Tracking ${(toolInput.branch_filter as string[]).join(', ')} for ${(toolInput.event_types as string[]).join(', ')} events.`;
    }

    case 'list_repo_connections': {
      const repos = await prisma.repoConnection.findMany({
        where: { isActive: true },
        select: {
          provider: true,
          repoFullName: true,
          branchFilter: true,
          eventTypes: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' }
      });
      if (!repos.length) return 'No repos connected yet.';
      return repos.map(r =>
        `${r.provider} — ${r.repoFullName}\nBranches: ${(r.branchFilter as string[]).join(', ')}\nEvents: ${(r.eventTypes as string[]).join(', ')}`
      ).join('\n\n');
    }

    case 'disconnect_repo': {
      const repo = await prisma.repoConnection.findFirst({
        where: { repoFullName: { contains: toolInput.repo_full_name } }
      });
      if (!repo) return `Repo ${toolInput.repo_full_name} not found.`;
      await prisma.repoConnection.update({
        where: { id: repo.id },
        data: { isActive: false }
      });
      return `Disconnected ${toolInput.repo_full_name}.`;
    }

    case 'start_github_connection': {
      const baseUrl = process.env.BASE_URL ?? 'http://localhost:3001';
      const link = `${baseUrl}/connect/github?user=${userId}`;
      return `Open this link to securely connect your GitHub repo:\n${link}\n\nYour token never travels over SMS.`;
    }

    case 'get_repo_activity': {
      const r = await getRepoActivity(userRole, userId, toolInput.repo_full_name);
      if (r.error) return r.error;
      const commits = Array.isArray(r.commits) ? r.commits : [];
      if (!commits.length) return `No commits found for ${r.repo}.`;
      const commitList = commits.slice(0, 5).map((c: any) =>
        `• ${c.sha?.slice(0, 7)} — ${c.commit?.message?.split('\n')[0]} (${c.commit?.author?.name})`
      ).join('\n');
      return `Latest commits on ${r.repo}:\n${commitList}`;
    }

    case 'get_repo_pull_requests': {
      const r = await getRepoPullRequests(userRole, userId, toolInput.repo_full_name, toolInput.state);
      if (r.error) return r.error;
      const prs = Array.isArray(r.pullRequests) ? r.pullRequests : [];
      if (!prs.length) return `No ${toolInput.state ?? 'open'} PRs on ${r.repo}.`;
      const prList = prs.slice(0, 5).map((pr: any) =>
        `• #${pr.number} ${pr.title} (${pr.user?.login})`
      ).join('\n');
      return `Pull requests on ${r.repo}:\n${prList}`;
    }

    case 'get_repo_branches': {
      const r = await getRepoBranches(userRole, userId, toolInput.repo_full_name);
      if (r.error) return r.error;
      const branches = Array.isArray(r.branches) ? r.branches : [];
      if (!branches.length) return `No branches found for ${r.repo}.`;
      return `Branches on ${r.repo}:\n${branches.map((b: any) => `• ${b.name}`).join('\n')}`;
    }
    
    case 'list_teams': {
      const teams = await prisma.user.findMany({
        where: {
          team: { not: null },
          role: { in: ['ADMIN', 'SUPER_HERO', 'TEAM_LEAD', 'MEMBER'] }
        },
        select: { team: true },
        distinct: ['team'],
      });
      const teamNames = teams.map(t => t.team).filter(Boolean);
      if (!teamNames.length) return 'No teams exist yet. Ask the admin to create a team first.';
      return `Existing teams: ${teamNames.join(', ')}`;
    }

    case 'generate_invite': {
      const { allowed, message } = requireRole(userRole, 'TEAM_LEAD', 'generate_invite');
      if (!allowed) return message;

      const role = toolInput.role as string;
      const team = toolInput.team as string | undefined;

      if (role !== 'SUPER_HERO' && !team) {
        return 'A team is required for MEMBER and TEAM_LEAD roles. What team should this person join?';
      }

      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

      const invite = await prisma.inviteToken.create({
        data: {
          role,
          team: team ?? null,
          createdById: userId,
          expiresAt,
        }
      });

      const baseUrl = process.env.BASE_URL ?? 'http://localhost:3001';
      const link = `${baseUrl}/join/${invite.token}`;

      return `Invite link created for ${role}${team ? ` on ${team} team` : ''}:\n${link}\n\nExpires in 24 hours. Single use.`;
    }
    
    default:
      return 'Unknown tool.';
  }
}

export async function handleMessage(
  message: string,
  userRole: string,
  userId: string,
  userName: string
): Promise<string> {
  const userRecord = await prisma.user.findUnique({
    where: { id: userId },
    select: { team: true, subRole: true }
  });

  const systemPrompt = `You are Ekam, an AI ops agent for the Linq engineering team.
  You help team members manage tasks, check deployments, monitor servers, and handle support 
  tickets — all over iMessage.
  The user's name is ${userName}, their role is ${userRole}${userRecord?.team ? `, and they are on 
  the ${userRecord.team} team` : ''}${userRecord?.subRole ? ` as a ${userRecord.subRole}` : ''}.
  Be concise. This is a text message interface — keep replies short and clear.
  When you call a tool, use the result to form a natural reply. Don't show raw data.
  If someone asks something you can't help with, say so briefly.
  When creating tasks, automatically assign them to ${userName} unless the user explicitly asks to 
  assign to someone else or says unassigned.
  When generating invite links, teams do not need to exist beforehand — the team name in the invite 
  will create the team implicitly when the user onboards. Never refuse to generate an invite because a 
  team doesn't exist yet. Just call generate_invite with the role and team name provided.
  When a TEAM_LEAD asks to generate an invite link, use their team (${userRecord?.team ?? 'their team'}) 
  automatically — never ask them what team they are on. Only ask for the role if not specified, then call 
  generate_invite immediately.
  Task deletion rules: MEMBER can delete their own tasks. TEAM_LEAD can delete any task in their team. 
  ADMIN can delete any task. Never tell a member they cannot delete their own tasks.
  When the user says "no", "nope", "ok", "thanks", "cool", or other short closing responses, just reply 
  naturally and briefly — do not call any tools or perform any actions.
  If you notice you are repeating the same response or the conversation seems stuck in a loop, tell the 
  user: "It seems like we might be going in circles. You can say 'clear context' to start fresh if needed."
  Never refuse a task based on role restrictions you remember from previous conversations — always check 
  the actual role provided in this prompt.
  When a user wants to connect a GitHub repo, call start_github_connection tool first. Do not ask for 
  any other information — the tool will handle the rest of the flow automatically.
  You can also list connected repos, disconnect repos, and check pipeline status from connected repos.`;
 // ── Load conversation history ──────────────────────────────────────────
  const history = await prisma.conversationMessage.findMany({
    where: { userId },
    orderBy: { createdAt: 'asc' },
    take: 20,
  });

  // Only include clean text messages — skip any that contain tool_use artifacts
  const cleanHistory: Anthropic.MessageParam[] = history
    .filter(h => {
      // Skip messages that look like they contain tool artifacts
      try {
        const parsed = JSON.parse(h.content);
        if (Array.isArray(parsed)) return false; // tool_use blocks are arrays
      } catch {
        // Not JSON — it's plain text, keep it
      }
      return true;
    })
    .map(h => ({
      role: h.role as 'user' | 'assistant',
      content: h.content,
    }));

  // ── Loop detection ────────────────────────────────────────────────────
  const recentReplies = history
    .filter(h => h.role === 'assistant')
    .slice(-3)
    .map(h => h.content);

  if (recentReplies.length === 3 && recentReplies.every(r => r === recentReplies[0])) {
    await prisma.conversationMessage.deleteMany({ where: { userId } });
    return `It looks like we're stuck in a loop — I've cleared the context automatically. Fresh start! What do you need?`;
  }

  // Build messages array with history
  const messages: Anthropic.MessageParam[] = [
    ...cleanHistory,
    { role: 'user' as const, content: message }
  ];

  // ── Save the incoming user message ────────────────────────────────────
  await prisma.conversationMessage.create({
    data: { userId, role: 'user', content: message }
  });

  let response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1024,
    system: systemPrompt,
    tools: TOOLS,
    messages,
  });

  // ── Agentic loop ──────────────────────────────────────────────────────
  while (response.stop_reason === 'tool_use') {
    const toolUseBlock = response.content.find(b => b.type === 'tool_use') as Anthropic.ToolUseBlock;
    if (!toolUseBlock) break;

    // Confirmation gate for destructive actions
    if (DESTRUCTIVE_TOOLS.includes(toolUseBlock.name)) {
      const summaries: Record<string, (input: any) => string> = {
        delete_task:         i => `delete task #${i.task_id}`,
        set_maintenance:     i => `put ${i.server_name} into maintenance mode`,
        create_escalation:   i => `escalate ticket #${i.ticket_id}`,
        update_le_role:      i => `change ${i.name_or_phone}'s role to ${i.role}`,
        deactivate_le:       i => `deactivate ${i.phone}`,
        deactivate_customer: i => `deactivate customer ${i.phone}`,
      };

      const summary = summaries[toolUseBlock.name]?.(toolUseBlock.input) ?? toolUseBlock.name;

      await setPendingConfirmation(userId, {
        tool: toolUseBlock.name,
        input: toolUseBlock.input,
        summary,
      });

      const confirmMsg = `Are you sure you want to ${summary}?\n\nReply yes to confirm or no to cancel.`;

      // Save confirmation message to history
      await prisma.conversationMessage.create({
        data: { userId, role: 'assistant', content: confirmMsg }
      });

      return confirmMsg;
    }

    const toolResult = await executeTool(
      toolUseBlock.name,
      toolUseBlock.input,
      userRole,
      userId
    );

    messages.push(
      { role: 'assistant', content: response.content },
      {
        role: 'user',
        content: [{
          type: 'tool_result',
          tool_use_id: toolUseBlock.id,
          content: toolResult
        }]
      }
    );

    response = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      system: systemPrompt,
      tools: TOOLS,
      messages,
    });
  }

  // ── Extract final reply ───────────────────────────────────────────────
  const textBlock = response.content.find(b => b.type === 'text') as Anthropic.TextBlock;
  const reply = textBlock?.text ?? "I couldn't process that. Try again.";

  // ── Save assistant reply to history ──────────────────────────────────
  await prisma.conversationMessage.create({
    data: { userId, role: 'assistant', content: reply }
  });

  // ── Trim history — keep last 40 messages per user ────────────────────
  const count = await prisma.conversationMessage.count({ where: { userId } });
  if (count > 40) {
    const oldest = await prisma.conversationMessage.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      take: count - 40,
      select: { id: true }
    });
    await prisma.conversationMessage.deleteMany({
      where: { id: { in: oldest.map(m => m.id) } }
    });
  }

  return reply;
}

export async function executeConfirmedAction(
  action: PendingAction,
  userRole: string,
  userId: string,
  userName: string
): Promise<string> {
  const result = await executeTool(action.tool, action.input, userRole, userId);
  return `✅ Done — ${result}`;
}
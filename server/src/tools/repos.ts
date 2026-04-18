/**
 * repos.ts — Live GitHub / GitLab Repository Tools
 *
 * Fetches repository data live from the GitHub API using tokens stored
 * in Doppler. No local caching — always fresh data.
 *
 * Tools: getRepoActivity · getRepoPullRequests · getRepoBranches
 *
 * Token retrieval: each tool looks up the repo's tokenRef in the DB,
 * fetches the raw token from Doppler, and uses it for the API call.
 * The token is never logged or stored beyond the request lifecycle.
 */
import prisma from '../db/prisma';
import { getSecret } from '../secrets/vault';
import { requireRole } from '../middleware/roleGate';

export async function getRepoActivity(
  userRole: string,
  userId: string,
  repoFullName?: string
) {
  const { allowed, message } = requireRole(userRole, 'MEMBER', 'get_repo_activity');
  if (!allowed) return { error: message };

  // Find the repo connection
  const repo = repoFullName
    ? await prisma.repoConnection.findFirst({
        where: { repoFullName: { contains: repoFullName }, isActive: true }
      })
    : await prisma.repoConnection.findFirst({
        where: { connectedById: userId, isActive: true }
      });

  if (!repo) return { error: 'No connected repo found. Connect a GitHub repo first.' };

  // Retrieve token from Doppler
  const token = await getSecret(repo.tokenRef);
  if (!token) return { error: 'Could not retrieve GitHub token. Please reconnect your repo.' };

  // Fetch latest commits from GitHub API
  const [owner, repoName] = repo.repoFullName.split('/');

  const [commitsRes, eventsRes] = await Promise.all([
    fetch(`https://api.github.com/repos/${owner}/${repoName}/commits?per_page=5`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github.v3+json',
      }
    }),
    fetch(`https://api.github.com/repos/${owner}/${repoName}/events?per_page=5`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github.v3+json',
      }
    })
  ]);

  const commits = commitsRes.ok ? await commitsRes.json() : [];
  const events  = eventsRes.ok  ? await eventsRes.json()  : [];

  return { repo: repo.repoFullName, commits, events };
}

export async function getRepoPullRequests(
  userRole: string,
  userId: string,
  repoFullName?: string,
  state: 'open' | 'closed' | 'all' = 'open'
) {
  const { allowed, message } = requireRole(userRole, 'MEMBER', 'get_repo_pull_requests');
  if (!allowed) return { error: message };

  const repo = repoFullName
    ? await prisma.repoConnection.findFirst({
        where: { repoFullName: { contains: repoFullName }, isActive: true }
      })
    : await prisma.repoConnection.findFirst({
        where: { connectedById: userId, isActive: true }
      });

  if (!repo) return { error: 'No connected repo found.' };

  const token = await getSecret(repo.tokenRef);
  if (!token) return { error: 'Could not retrieve GitHub token.' };

  const [owner, repoName] = repo.repoFullName.split('/');

  const res = await fetch(
    `https://api.github.com/repos/${owner}/${repoName}/pulls?state=${state}&per_page=10`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github.v3+json',
      }
    }
  );

  const prs = res.ok ? await res.json() : [];
  return { repo: repo.repoFullName, pullRequests: prs };
}

export async function getRepoBranches(
  userRole: string,
  userId: string,
  repoFullName?: string
) {
  const { allowed, message } = requireRole(userRole, 'MEMBER', 'get_repo_branches');
  if (!allowed) return { error: message };

  const repo = repoFullName
    ? await prisma.repoConnection.findFirst({
        where: { repoFullName: { contains: repoFullName }, isActive: true }
      })
    : await prisma.repoConnection.findFirst({
        where: { connectedById: userId, isActive: true }
      });

  if (!repo) return { error: 'No connected repo found.' };

  const token = await getSecret(repo.tokenRef);
  if (!token) return { error: 'Could not retrieve GitHub token.' };

  const [owner, repoName] = repo.repoFullName.split('/');

  const res = await fetch(
    `https://api.github.com/repos/${owner}/${repoName}/branches`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github.v3+json',
      }
    }
  );

  const branches = res.ok ? await res.json() : [];
  return { repo: repo.repoFullName, branches };
}
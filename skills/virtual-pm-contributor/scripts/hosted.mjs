import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

export const HOSTED_ORIGIN = 'https://workloop-hackathon-amit.netlify.app';
const EMAIL = /^[^\s@]+@dialpad\.com$/i;

function git(cwd, ...args) {
  return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

export function approvedOrigin(value = process.env.WORKLOOP_API_URL ?? HOSTED_ORIGIN) {
  let url;
  try { url = new URL(value); } catch { throw new Error('Workloop origin is invalid'); }
  const local = url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.origin !== HOSTED_ORIGIN && !local) throw new Error('Workloop origin is not approved');
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error('Workloop URL must be an origin without credentials or path');
  return url.origin;
}

export function githubRemote(remote) {
  const match = String(remote).trim().match(/^(?:https:\/\/github\.com\/|git@github\.com:)([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?$/);
  return match ? match[1].toLowerCase() : null;
}

function credentialPath() {
  return join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'workloop', 'credential.json');
}

function readCredential(origin, path = credentialPath()) {
  if (!existsSync(path)) return null;
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.isSymbolicLink() || (typeof process.getuid === 'function' && stat.uid !== process.getuid()) || (stat.mode & 0o077) !== 0) {
    throw new Error('Workloop session file has unsafe ownership or permissions');
  }
  let credential;
  try { credential = JSON.parse(readFileSync(path, 'utf8')); } catch { return null; }
  if (credential.origin !== origin || !/^wl_[A-Za-z0-9_-]+$/.test(credential.token ?? '')) return null;
  const expiresAt = Date.parse(credential.expiresAt);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now() + 60_000) return null;
  return credential.token;
}

function saveCredential(origin, token, expiresAt, path = credentialPath()) {
  const directory = dirname(path);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const dirStat = lstatSync(directory);
  if (!dirStat.isDirectory() || dirStat.isSymbolicLink() || (typeof process.getuid === 'function' && dirStat.uid !== process.getuid())) {
    throw new Error('Workloop session directory has unsafe ownership');
  }
  if ((dirStat.mode & 0o077) !== 0) chmodSync(directory, 0o700);
  const temp = `${path}.${process.pid}.${Date.now()}.tmp`;
  try {
    writeFileSync(temp, JSON.stringify({ origin, token, expiresAt }), { mode: 0o600, flag: 'wx' });
    renameSync(temp, path);
  } finally { rmSync(temp, { force: true }); }
}

async function request(fetchImpl, origin, path, { method = 'GET', token, body } = {}) {
  let response;
  try {
    response = await fetchImpl(new URL(path, origin), {
      method,
      redirect: 'error',
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(15_000),
    });
  } catch { throw new Error('Workloop could not be reached; no project was matched'); }
  if (!response.ok) {
    const error = new Error(`Workloop request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

async function deviceSignIn(fetchImpl, origin, { announce = message => process.stderr.write(`${message}\n`), sleep = ms => new Promise(done => setTimeout(done, ms)) } = {}) {
  const challenge = await request(fetchImpl, origin, '/v1/auth/device/start', { method: 'POST', body: {} });
  const url = new URL(challenge.verificationUrl);
  if (url.origin !== origin || !challenge.deviceId || !challenge.pollSecret || !challenge.userCode || !Number.isFinite(Date.parse(challenge.expiresAt))) {
    throw new Error('Workloop returned an invalid sign-in request');
  }
  announce(`Sign in to Workloop: ${url.href}`);
  announce(`Code: ${challenge.userCode}`);
  while (Date.now() < Date.parse(challenge.expiresAt)) {
    await sleep(2000);
    const result = await request(fetchImpl, origin, '/v1/auth/device/poll', {
      method: 'POST', body: { deviceId: challenge.deviceId, pollSecret: challenge.pollSecret },
    });
    if (result.status === 'pending') continue;
    if (result.status !== 'authorized' || !/^wl_[A-Za-z0-9_-]+$/.test(result.token ?? '') || !Number.isFinite(Date.parse(result.expiresAt))) {
      throw new Error('Workloop sign-in did not complete');
    }
    saveCredential(origin, result.token, result.expiresAt);
    return result.token;
  }
  throw new Error('Workloop sign-in expired');
}

export function chooseBoundProject({ accountEmail, repository, branch, gitEmail, projects }) {
  if (!EMAIL.test(accountEmail ?? '') || !repository || !Array.isArray(projects)) throw new Error('A signed-in account and repository are required');
  const matches = projects.filter(project => project.repository?.name?.toLowerCase() === repository.toLowerCase()
    && Array.isArray(project.members) && project.members.some(member => member.email?.toLowerCase() === accountEmail.toLowerCase()));
  if (matches.length !== 1) return { status: matches.length ? 'ambiguous' : 'unmatched', matchCount: matches.length };
  const project = matches[0];
  return {
    status: project.repository.branch === branch && gitEmail.toLowerCase() === accountEmail.toLowerCase() ? 'matched' : 'review',
    projectId: project.id,
    projectName: project.name,
    projectUrl: `${HOSTED_ORIGIN}/p/${project.id}`,
    workloopAccount: accountEmail.toLowerCase(),
    repository,
    watchedBranch: project.repository.branch,
    localBranch: branch,
    gitIdentityMatches: gitEmail.toLowerCase() === accountEmail.toLowerCase(),
    ownersMembership: 'not independently checked',
    attribution: 'not verified by Git metadata',
  };
}

export async function connectHostedProject({ cwd = process.cwd(), origin = approvedOrigin(), fetchImpl = fetch, announce, sleep } = {}) {
  const repo = git(cwd, 'rev-parse', '--show-toplevel');
  const repository = githubRemote(git(repo, 'remote', 'get-url', 'origin'));
  if (!repository) throw new Error('This project needs a supported GitHub origin before automatic matching');
  const localBranch = git(repo, 'branch', '--show-current');
  const gitEmail = git(repo, 'config', 'user.email');
  let token = readCredential(origin);
  if (!token) token = await deviceSignIn(fetchImpl, origin, { announce, sleep });
  let account;
  let listing;
  try {
    account = await request(fetchImpl, origin, '/v1/me', { token });
    listing = await request(fetchImpl, origin, '/v1/projects', { token });
  } catch (error) {
    if (error.status !== 401) throw error;
    token = await deviceSignIn(fetchImpl, origin, { announce, sleep });
    account = await request(fetchImpl, origin, '/v1/me', { token });
    listing = await request(fetchImpl, origin, '/v1/projects', { token });
  }
  if (!EMAIL.test(account?.email ?? '') || !Array.isArray(listing?.projects)) throw new Error('Workloop did not verify a Dialpad member and project list');
  const details = [];
  for (const item of listing.projects) {
    if (!/^[0-9a-f-]{36}$/i.test(item.id ?? '')) throw new Error('Workloop returned an invalid project');
    details.push(await request(fetchImpl, origin, `/v1/projects/${item.id}`, { token }));
  }
  const selected = chooseBoundProject({ accountEmail: account.email, repository, branch: localBranch, gitEmail, projects: details });
  if (selected.projectUrl) selected.projectUrl = `${origin}/p/${selected.projectId}`;
  return selected;
}

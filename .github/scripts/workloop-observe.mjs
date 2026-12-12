#!/usr/bin/env node
// Run after a repository's mapped QA step in GitHub Actions. The project-scoped
// token can post observations only; it cannot read plans or act as a member.
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const SHA = /^[0-9a-f]{40,64}$/i;

export function qaFromReport(report) {
  if (!report) return { passed: 0, failed: 0, notRun: 1,
    scenarios: [{ id: 'report-missing', title: 'Mapped QA report unavailable', automated: 'NOT RUN' }] };
  const summary = report.summary ?? {};
  const scenarios = Array.isArray(report.scenarios) ? report.scenarios.map((scenario) => ({
    id: scenario.id, title: scenario.title, automated: scenario.automated,
  })) : [];
  return { passed: summary.passed, failed: summary.failed, notRun: summary.notRun, scenarios };
}

export async function changedPaths(before, head, git = async (...args) => (await run('git', args, { maxBuffer: 1024 * 1024 })).stdout) {
  if (!SHA.test(head)) throw new Error('GitHub head commit is invalid.');
  const args = SHA.test(before) && !/^0+$/.test(before)
    ? ['diff', '--name-only', '--diff-filter=ACMRD', before, head, '--']
    : ['diff-tree', '--root', '--no-commit-id', '--name-only', '-r', head, '--'];
  const paths = [...new Set((await git(...args)).split(/\r?\n/).filter(Boolean))].sort();
  if (paths.length > 200) throw new Error('Too many changed paths for one Workloop observation.');
  return paths;
}

export async function buildObservation({ env = process.env, git, read = readFile } = {}) {
  const event = JSON.parse(await read(env.GITHUB_EVENT_PATH, 'utf8'));
  const commit = env.GITHUB_SHA;
  const paths = await changedPaths(event.before, commit, git);
  let report = null;
  if (env.WORKLOOP_QA_REPORT) {
    try { report = JSON.parse(await read(env.WORKLOOP_QA_REPORT, 'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  const occurredAt = (await (git ?? (async (...args) => (await run('git', args)).stdout))('show', '-s', '--format=%cI', commit)).trim();
  return {
    repository: env.GITHUB_REPOSITORY,
    branch: env.GITHUB_REF_NAME,
    deliveryId: `github-run-${env.GITHUB_RUN_ID}-${env.GITHUB_RUN_ATTEMPT ?? '1'}`,
    commit,
    runId: env.GITHUB_RUN_ID,
    runAttempt: Number(env.GITHUB_RUN_ATTEMPT ?? '1'),
    occurredAt,
    changedPaths: paths,
    qa: qaFromReport(report),
  };
}

export async function sendObservation(payload, { endpoint, token, send = fetch } = {}) {
  const parsed = new URL(endpoint);
  const projectObservation = /^\/v1\/projects\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/observations$/;
  if (parsed.origin !== 'https://workloop-hackathon-amit.netlify.app'
    || parsed.username || parsed.password || parsed.search || parsed.hash
    || !projectObservation.test(parsed.pathname) || parsed.href !== endpoint) {
    throw new Error('Workloop observation endpoint is not the approved private project route.');
  }
  if (!token?.startsWith('wo_')) throw new Error('A project-scoped Workloop observation token is required.');
  const response = await send(endpoint, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20_000),
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload) });
  if (response.redirected) throw new Error('Workloop observation redirect was rejected.');
  if (!response.ok) throw new Error(`Workloop rejected the observation (${response.status}).`);
  return response.json();
}

async function main() {
  if (process.env.GITHUB_ACTIONS !== 'true') throw new Error('Run this observer inside GitHub Actions.');
  const payload = await buildObservation();
  const result = await sendObservation(payload, {
    endpoint: process.env.WORKLOOP_OBSERVATION_URL,
    token: process.env.WORKLOOP_OBSERVER_TOKEN,
  });
  process.stdout.write(`Workloop observation ${result.replay ? 'already recorded' : 'recorded'}; ${result.matchedTaskIds.length} mapped task(s).\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    // Do not log the request, token, payload, plans, or service response body.
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}

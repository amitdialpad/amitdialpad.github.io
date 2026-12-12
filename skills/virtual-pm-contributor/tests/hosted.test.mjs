import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { approvedOrigin, chooseBoundProject, connectHostedProject, githubRemote, HOSTED_ORIGIN } from '../scripts/hosted.mjs';

const id = '5faa26ab-aa1c-474c-bc84-861fc2cb7b4f';
const project = { id, name: 'Virtual PM pilot', repository: { name: 'amitdialpad/amitdialpad.github.io', branch: 'main' },
  members: [{ email: 'amit.ayre@dialpad.com' }] };

test('only the approved Workloop origin or loopback is accepted', () => {
  assert.equal(approvedOrigin(), HOSTED_ORIGIN);
  assert.equal(approvedOrigin('http://127.0.0.1:5197'), 'http://127.0.0.1:5197');
  assert.throws(() => approvedOrigin('https://other.example'));
  assert.throws(() => approvedOrigin(`${HOSTED_ORIGIN}/p/${id}`));
  assert.throws(() => approvedOrigin('https://user:pass@workloop-hackathon-amit.netlify.app/'));
});

test('GitHub remote parsing does not accept unrelated origins', () => {
  assert.equal(githubRemote('https://github.com/amitdialpad/amitdialpad.github.io.git'), 'amitdialpad/amitdialpad.github.io');
  assert.equal(githubRemote('git@github.com:amitdialpad/amitdialpad.github.io.git'), 'amitdialpad/amitdialpad.github.io');
  assert.equal(githubRemote('https://github.com.evil.example/amitdialpad/amitdialpad.github.io'), null);
});

test('signed-in member and exact bound repository match without selecting a pod', () => {
  const input = { accountEmail: 'amit.ayre@dialpad.com', repository: 'amitdialpad/amitdialpad.github.io',
    branch: 'main', gitEmail: 'amit.ayre@dialpad.com', projects: [project] };
  const result = chooseBoundProject(input);
  assert.equal(result.status, 'matched');
  assert.equal(result.projectUrl, `${HOSTED_ORIGIN}/p/${id}`);
  assert.equal(result.ownersMembership, 'not independently checked');
  assert.equal(result.attribution, 'not verified by Git metadata');
  assert.equal(chooseBoundProject({ ...input, projects: [project, project] }).status, 'ambiguous');
  assert.equal(chooseBoundProject({ ...input, projects: [{ ...project, repository: null }] }).status, 'unmatched');
  assert.equal(chooseBoundProject({ ...input, branch: 'feature' }).status, 'review');
  assert.equal(chooseBoundProject({ ...input, gitEmail: 'other@dialpad.com' }).status, 'review');
  assert.equal(chooseBoundProject({ ...input, projects: [{ ...project, members: [{ email: 'other@dialpad.com' }] }] }).status, 'unmatched');
});

test('first use signs in once and reads a member-scoped project without exposing the credential', async () => {
  const temp = mkdtempSync(join(tmpdir(), 'virtual-pm-connect-'));
  const repo = join(temp, 'repo');
  mkdirSync(repo);
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Amit Ayre');
  git('config', 'user.email', 'amit.ayre@dialpad.com');
  git('remote', 'add', 'origin', 'https://github.com/amitdialpad/amitdialpad.github.io.git');
  const previous = process.env.XDG_CONFIG_HOME;
  process.env.XDG_CONFIG_HOME = join(temp, 'config');
  const seen = [];
  const fetchImpl = async (url, options) => {
    const path = new URL(url).pathname;
    seen.push({ path, authorization: options.headers.Authorization ?? null, redirect: options.redirect });
    const result = path === '/v1/auth/device/start' ? { deviceId: 'device', pollSecret: 'secret', userCode: 'CODE',
      verificationUrl: `${HOSTED_ORIGIN}/activate?deviceId=device&code=CODE`, expiresAt: new Date(Date.now() + 60_000).toISOString() }
      : path === '/v1/auth/device/poll' ? { status: 'authorized', token: 'wl_testtoken', expiresAt: new Date(Date.now() + 60 * 60_000).toISOString() }
        : path === '/v1/me' ? { email: 'amit.ayre@dialpad.com' }
          : path === '/v1/projects' ? { projects: [{ id, name: project.name }] }
            : path === `/v1/projects/${id}` ? project : null;
    if (!result) throw new Error(`Unexpected request: ${path}`);
    return { ok: true, json: async () => result };
  };
  try {
    const result = await connectHostedProject({ cwd: repo, fetchImpl, announce: () => {}, sleep: async () => {} });
    assert.equal(result.status, 'matched');
    assert.equal(result.projectUrl, `${HOSTED_ORIGIN}/p/${id}`);
    assert.ok(!JSON.stringify(result).includes('wl_testtoken'));
    const path = join(temp, 'config', 'workloop', 'credential.json');
    assert.equal(statSync(path).mode & 0o077, 0);
    assert.ok(readFileSync(path, 'utf8').includes('wl_testtoken'));
    assert.ok(seen.every(request => request.redirect === 'error'));
    assert.equal(seen.filter(request => request.path === '/v1/auth/device/start').length, 1);
    const second = await connectHostedProject({ cwd: repo, fetchImpl, announce: () => { throw new Error('Unexpected sign-in'); } });
    assert.equal(second.status, 'matched');
    assert.equal(seen.filter(request => request.path === '/v1/auth/device/start').length, 1);
  } finally {
    if (previous === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = previous;
  }
});

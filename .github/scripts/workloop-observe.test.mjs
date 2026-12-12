import test from 'node:test';
import assert from 'node:assert/strict';
import { sendObservation } from './workloop-observe.mjs';

const valid = 'https://workloop-hackathon-amit.netlify.app/v1/projects/5faa26ab-aa1c-474c-bc84-861fc2cb7b4f/observations';
const token = 'wo_test-project-scoped-token';
const payload = { repository: 'amitdialpad/amitdialpad.github.io', branch: 'main' };

test('sends only to the exact private project route with redirects disabled', async () => {
  let calls = 0;
  const result = await sendObservation(payload, { endpoint: valid, token, send: async (url, options) => {
    calls++;
    assert.equal(url, valid);
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers.Authorization, `Bearer ${token}`);
    return { ok: true, redirected: false, json: async () => ({ replay: false, matchedTaskIds: [] }) };
  } });
  assert.equal(calls, 1);
  assert.equal(result.replay, false);
});

test('rejects hostile endpoint variables before exposing the bearer token', async () => {
  const attempts = [
    'https://evil.example/v1/projects/5faa26ab-aa1c-474c-bc84-861fc2cb7b4f/observations',
    'https://workloop-hackathon-amit.netlify.app.evil.example/v1/projects/5faa26ab-aa1c-474c-bc84-861fc2cb7b4f/observations',
    'https://attacker@workloop-hackathon-amit.netlify.app/v1/projects/5faa26ab-aa1c-474c-bc84-861fc2cb7b4f/observations',
    'https://workloop-hackathon-amit.netlify.app/v1/projects/5faa26ab-aa1c-474c-bc84-861fc2cb7b4f/other',
    'https://workloop-hackathon-amit.netlify.app/v1/projects/5faa26ab-aa1c-474c-bc84-861fc2cb7b4f/observations?next=https://evil.example',
    'http://workloop-hackathon-amit.netlify.app/v1/projects/5faa26ab-aa1c-474c-bc84-861fc2cb7b4f/observations',
  ];
  let calls = 0;
  for (const endpoint of attempts) {
    await assert.rejects(() => sendObservation(payload, { endpoint, token, send: async () => { calls++; } }), /approved private project route/);
  }
  assert.equal(calls, 0);
});

test('rejects a redirect even if a mock transport tries to follow it', async () => {
  await assert.rejects(() => sendObservation(payload, { endpoint: valid, token, send: async () => ({ redirected: true, ok: true }) }), /redirect was rejected/);
});

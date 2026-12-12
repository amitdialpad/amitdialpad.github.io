import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareConfluenceCheckpoint } from '../scripts/confluence.mjs';

const page = { id: '3425370124', snapshotToken: 'v:3', body: '<h2>Human plan</h2><p>Keep this edit.</p>' };
const model = { schema: 1, sourceDigest: 'a'.repeat(64), accepted: [{ title: '<untrusted>', state: 'Working', qa: 'Not run', actor: { name: 'Amit' }, source: { url: 'https://github.com/example/repo/commit/123', version: '123' } }], held: [{ id: 'held' }] };

test('Confluence checkpoint preserves human content and remains a version-bound proposal', () => {
  const proposal = prepareConfluenceCheckpoint(page, model);
  assert.equal(proposal.changed, true);
  assert.equal(proposal.snapshotToken, 'v:3');
  assert.ok(proposal.body.startsWith(page.body));
  assert.ok(proposal.body.includes('&lt;untrusted&gt;'));
  assert.ok(!proposal.body.includes('<untrusted>'));
  assert.ok(proposal.body.includes('1 held for review'));
  assert.equal(prepareConfluenceCheckpoint({ ...page, body: proposal.body }, model).changed, false);
});

test('Confluence checkpoint rejects missing version and unsafe source URL', () => {
  assert.throws(() => prepareConfluenceCheckpoint({ ...page, snapshotToken: '' }, model));
  const unsafe = structuredClone(model);
  unsafe.accepted[0].source.url = 'javascript:alert(1)';
  const proposal = prepareConfluenceCheckpoint(page, unsafe);
  assert.ok(!proposal.body.includes('javascript:'));
});

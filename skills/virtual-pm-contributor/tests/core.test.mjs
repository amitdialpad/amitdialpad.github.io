import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collect, loadConfig, makeModel, render } from '../scripts/core.mjs';
import { fileURLToPath } from 'node:url';

function git(cwd, ...args) {
  return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' }).trim();
}

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'virtual-pm-proof-'));
  const repo = join(root, 'repo');
  mkdirSync(repo);
  git(repo, 'init', '-q');
  git(repo, 'config', 'user.name', 'Amit Test');
  git(repo, 'config', 'user.email', 'amit@example.com');
  writeFileSync(join(repo, 'README.md'), 'baseline\n');
  git(repo, 'add', '.');
  git(repo, 'commit', '-qm', 'Initial project');
  mkdirSync(join(repo, 'src'));
  writeFileSync(join(repo, 'src', 'feature.js'), 'export const value = 1;\n');
  git(repo, 'add', '.');
  git(repo, 'commit', '-qm', 'Build project feature');
  const hash = git(repo, 'rev-parse', 'HEAD');
  const doc = join(root, 'plan.md');
  writeFileSync(doc, '# Real plan\n');
  const receipt = join(root, 'github.json');
  writeFileSync(receipt, JSON.stringify({ source: 'GitHub connector', repositoryUrl: 'https://github.com/example/repo', commits: [{ hash, title: 'Build project feature', authorName: 'Amit Test', authorEmail: 'amit@example.com', occurredAt: new Date().toISOString(), url: `https://github.com/example/repo/commit/${hash}`, paths: ['src/feature.js'] }] }));
  const configPath = join(root, 'project.json');
  writeFileSync(configPath, JSON.stringify({ version: 1, project: { id: 'pilot', name: 'Pilot' }, person: { name: 'Amit Test', email: 'amit@example.com' }, sources: { repositories: [{ path: repo, url: 'https://github.com/example/repo', taskMap: [{ title: 'Feature', paths: ['src/'] }] }], githubReceipts: [{ path: receipt }], documents: [{ path: doc, title: 'Plan' }] }, output: join(root, 'out') }));
  return { root, repo, configPath, hash };
}

test('deduplicates a Git commit across local Git and connector evidence without declaring Done', () => {
  const { configPath, hash } = fixture();
  const config = loadConfig(configPath);
  const model = makeModel(config, collect(config));
  assert.equal(model.accepted.filter(event => event.id === `git:${hash}`).length, 1);
  assert.equal(model.accepted.find(event => event.id === `git:${hash}`).state, 'Working');
  assert.equal(model.accepted.find(event => event.id === `git:${hash}`).qa, 'Not run');
  assert.equal(model.held.filter(event => event.kind === 'document').length, 1);
  assert.ok(model.held.every(event => event.state !== 'Done'));
});

test('unmapped code is held instead of being assigned to an unrelated task', () => {
  const { repo, configPath } = fixture();
  writeFileSync(join(repo, 'other.txt'), 'unmapped\n');
  git(repo, 'add', '.');
  git(repo, 'commit', '-qm', 'Unmapped work');
  const config = loadConfig(configPath);
  const model = makeModel(config, collect(config));
  assert.ok(model.held.some(event => event.title === 'Unmapped work' && event.reason.includes('No mapped task')));
  assert.ok(!model.accepted.some(event => event.title === 'Unmapped work'));
});

test('multiple registered project paths exclude unrelated shared-repository commits', () => {
  const { repo, configPath } = fixture();
  mkdirSync(join(repo, 'skill'));
  writeFileSync(join(repo, 'skill', 'guide.md'), 'contributor setup\n');
  git(repo, 'add', '.');
  git(repo, 'commit', '-qm', 'Update contributor skill');
  writeFileSync(join(repo, 'other.txt'), 'another project\n');
  git(repo, 'add', '.');
  git(repo, 'commit', '-qm', 'Unrelated project update');
  const raw = JSON.parse(readFileSync(configPath, 'utf8'));
  raw.sources.repositories[0].subdirectories = ['src', 'skill'];
  raw.sources.repositories[0].taskMap.push({ title: 'Contributor skill', paths: ['skill/'] });
  writeFileSync(configPath, JSON.stringify(raw));
  const model = makeModel(loadConfig(configPath), collect(loadConfig(configPath)));
  assert.ok(model.accepted.some(event => event.title === 'Update contributor skill'));
  assert.ok(![...model.accepted, ...model.held].some(event => event.title === 'Unrelated project update'));
});

test('local output renders source links, escapes untrusted titles, and does not expose absolute document paths', () => {
  const { root, configPath } = fixture();
  const config = loadConfig(configPath);
  const model = makeModel(config, collect(config));
  model.accepted[0].title = '<script>alert(1)</script>';
  render(config, model);
  const html = readFileSync(join(config.output, 'pod.html'), 'utf8');
  const data = readFileSync(join(config.output, 'model.json'), 'utf8');
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('View source'));
  assert.ok(!data.includes(join(root, 'plan.md')));
});

test('first-run init creates a local config and preserves it on repeat', () => {
  const { repo } = fixture();
  const script = fileURLToPath(new URL('../scripts/cli.mjs', import.meta.url));
  execFileSync('node', [script, 'init'], { cwd: repo, encoding: 'utf8' });
  const path = join(repo, '.virtual-pm-contributor', 'project.json');
  const first = readFileSync(path, 'utf8');
  assert.equal(JSON.parse(first).person.email, 'amit@example.com');
  assert.deepEqual(JSON.parse(first).sources.repositories[0].taskMap, []);
  execFileSync('node', [script, 'init'], { cwd: repo, encoding: 'utf8' });
  assert.equal(readFileSync(path, 'utf8'), first);
});

test('unchanged evidence keeps the same build timestamp and output files', () => {
  const { configPath } = fixture();
  const config = loadConfig(configPath);
  const first = makeModel(config, collect(config));
  render(config, first);
  const page = join(config.output, 'pod.html');
  const before = statSync(page).mtimeMs;
  const second = makeModel(config, collect(config), first);
  render(config, second);
  assert.equal(second.generatedAt, first.generatedAt);
  assert.equal(statSync(page).mtimeMs, before);
});

test('changed task mapping changes the digest and rebuild timestamp', () => {
  const { configPath } = fixture();
  const config = loadConfig(configPath);
  const first = makeModel(config, collect(config));
  config.sources.repositories[0].taskMap = [];
  const second = makeModel(config, collect(config), first);
  assert.notEqual(second.sourceDigest, first.sourceDigest);
  assert.ok(second.held.some(event => event.kind === 'code'));
});

test('a local personal preview excludes other contributors and never creates their pages', () => {
  const { repo, configPath } = fixture();
  git(repo, 'config', 'user.name', 'Josh Test');
  git(repo, 'config', 'user.email', 'josh@example.com');
  writeFileSync(join(repo, 'src', 'second.js'), 'export const second = true;\n');
  git(repo, 'add', '.');
  git(repo, 'commit', '-qm', 'Build second project feature');
  const raw = JSON.parse(readFileSync(configPath, 'utf8'));
  raw.contributors = [{ name: 'Amit Test', email: 'amit@example.com' }, { name: 'Josh Test', email: 'josh@example.com' }];
  writeFileSync(configPath, JSON.stringify(raw));
  const config = loadConfig(configPath);
  const model = makeModel(config, collect(config));
  model.held.push({ ...model.held[0], id: 'held:josh', title: 'Josh private review', actor: { name: 'Josh Test', email: 'josh@example.com' } });
  model.held.push({ ...model.held[0], id: 'held:unknown', title: 'Unknown private review', actor: { name: 'Unknown', email: 'unknown@example.com' } });
  render(config, model);
  const pod = readFileSync(join(config.output, 'pod.html'), 'utf8');
  const amit = readFileSync(join(config.output, 'personal.html'), 'utf8');
  assert.ok(!readdirSync(config.output).some(file => /^person-[a-f0-9]{12}\.html$/.test(file)));
  assert.ok(pod.includes('Build second project feature'));
  assert.ok(pod.includes('Josh private review'));
  assert.ok(!amit.includes('Build second project feature'));
  assert.ok(!amit.includes('Josh private review'));
  assert.ok(!amit.includes('Unknown private review'));
  assert.ok(!amit.includes('person-'));
  assert.ok(!amit.includes('josh@example.com'));
  const amitHeldCount = model.held.filter(event => event.actor?.email?.toLowerCase() === 'amit@example.com').length;
  assert.ok(amit.includes(`Needs review · ${amitHeldCount}`));

  const joshConfig = { ...config, person: raw.contributors[1], output: join(config.output, 'josh-local') };
  const joshModel = makeModel(joshConfig, collect(joshConfig));
  joshModel.held.push({ ...model.held.find(event => event.id === 'held:josh') });
  render(joshConfig, joshModel);
  const josh = readFileSync(join(joshConfig.output, 'personal.html'), 'utf8');
  assert.ok(josh.includes('Build second project feature'));
  assert.ok(josh.includes('Josh private review'));
  assert.ok(!josh.includes('Build project feature'));
  assert.ok(!josh.includes('Unknown private review'));
  assert.ok(!josh.includes('person-'));
});

test('a rebuild removes older generated cross-contributor preview files only', () => {
  const { configPath } = fixture();
  const config = loadConfig(configPath);
  const model = makeModel(config, collect(config));
  const old = join(config.output, 'person-0123456789ab.html');
  const unrelated = join(config.output, 'person-abcdefabcdef.html');
  mkdirSync(config.output, { recursive: true });
  writeFileSync(old, '<!doctype html><html lang="en"><title>Virtual PM · local pilot</title>Local preview');
  writeFileSync(unrelated, 'A user-created file with a matching name');
  render(config, model);
  assert.ok(!readdirSync(config.output).includes('person-0123456789ab.html'));
  assert.equal(readFileSync(unrelated, 'utf8'), 'A user-created file with a matching name');
});

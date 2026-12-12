import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync, unlinkSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';

const sha = value => createHash('sha256').update(value).digest('hex');
const safeText = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const safeUrl = value => typeof value === 'string' && /^https:\/\/[^\s<>"']+$/i.test(value) ? value : null;

function localPath(base, value) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('A project source path is missing');
  return isAbsolute(value) ? resolve(value) : resolve(base, value);
}

function git(repo, ...args) {
  return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

export function loadConfig(file) {
  const base = dirname(resolve(file));
  const config = JSON.parse(readFileSync(file, 'utf8'));
  if (config.version !== 1 || !/^[a-z0-9][a-z0-9-]*$/.test(config.project?.id ?? '')) throw new Error('Invalid project configuration');
  if (!config.project.name || !config.person?.email || !config.person?.name) throw new Error('Project or person is missing');
  config.contributors ??= [config.person];
  if (!Array.isArray(config.contributors) || config.contributors.length < 1 || config.contributors.some(person => !person?.name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(person.email ?? ''))) throw new Error('Contributor registry is invalid');
  if (!config.contributors.some(person => person.email.toLowerCase() === config.person.email.toLowerCase())) throw new Error('Current person is absent from the contributor registry');
  if (new Set(config.contributors.map(person => person.email.toLowerCase())).size !== config.contributors.length) throw new Error('Contributor registry has duplicate email addresses');
  if (config.project.confluenceUrl && !safeUrl(config.project.confluenceUrl)) throw new Error('Invalid project Confluence URL');
  if (!Array.isArray(config.sources?.repositories) || !Array.isArray(config.sources?.documents)) throw new Error('Source lists are missing');
  for (const item of config.sources.repositories) {
    item.path = localPath(base, item.path);
    if (!existsSync(item.path)) throw new Error(`Repository unavailable: ${item.path}`);
    if (!Array.isArray(item.taskMap)) item.taskMap = [];
    git(item.path, 'rev-parse', '--show-toplevel');
  }
  for (const item of config.sources.documents) {
    item.path = localPath(base, item.path);
    if (!existsSync(item.path)) throw new Error(`Document unavailable: ${item.path}`);
  }
  for (const item of config.sources.githubReceipts ?? []) {
    item.path = localPath(base, item.path);
    if (!existsSync(item.path)) throw new Error(`GitHub receipt unavailable: ${item.path}`);
  }
  config.output = localPath(base, config.output ?? './output');
  return config;
}

function commitEvents(config, repoConfig) {
  const repo = repoConfig.path;
  const limit = Math.min(Math.max(Number(repoConfig.maxCommits ?? 30), 1), 200);
  const format = '%H%x1f%an%x1f%ae%x1f%aI%x1f%s%x1e';
  const selectedPaths = repoConfig.subdirectories ?? (repoConfig.subdirectory ? [repoConfig.subdirectory] : []);
  if (!Array.isArray(selectedPaths) || selectedPaths.some(path => typeof path !== 'string' || !/^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*\/?$/.test(path))) throw new Error('Invalid repository path filter');
  const selector = selectedPaths.length ? ['--', ...selectedPaths] : [];
  const raw = git(repo, 'log', `-n${limit}`, `--format=${format}`, ...selector);
  const events = [];
  for (const record of raw.split('\x1e')) {
    if (!record.trim()) continue;
    const [hash, author, email, date, subject] = record.trim().split('\x1f');
    if (!/^[a-f0-9]{40}$/.test(hash) || !email || !date) continue;
    const paths = git(repo, 'diff-tree', '--no-commit-id', '--name-only', '-r', hash, ...selector).split('\n').filter(Boolean);
    const mapped = repoConfig.taskMap.filter(task => paths.some(path => task.paths?.some(prefix => path === prefix || path.startsWith(prefix.endsWith('/') ? prefix : `${prefix}/`))));
    const actorMatches = config.contributors.some(person => person.email.toLowerCase() === email.toLowerCase());
    const id = `git:${hash}`;
    const url = typeof repoConfig.url === 'string' && /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/.test(repoConfig.url)
      ? `${repoConfig.url.replace(/\/$/, '')}/commit/${hash}` : null;
    events.push({ id, kind: 'code', projectId: config.project.id, title: subject, actor: { name: author, email, basis: 'Git author metadata' }, occurredAt: date, source: { url, version: hash, paths }, tasks: mapped.map(task => task.title), state: mapped.length ? 'Working' : 'Held', qa: 'Not run', review: actorMatches && mapped.length ? 'Source-linked' : 'Needs review', reason: !actorMatches ? 'Contributor is absent from the registered pilot roster' : !mapped.length ? 'No mapped task for changed paths' : null });
  }
  return events;
}

function documentEvents(config, item) {
  const content = readFileSync(item.path);
  const digest = sha(content);
  const stat = statSync(item.path);
  return [{ id: `file:${digest}`, kind: 'document', projectId: config.project.id, title: item.title ?? basename(item.path), actor: { name: config.person.name, email: config.person.email, basis: 'Configured local owner; author unverified' }, occurredAt: stat.mtime.toISOString(), source: { url: item.url ?? null, version: digest, paths: [basename(item.path)] }, tasks: [], state: 'Working', qa: 'Not run', review: 'Needs review', reason: 'Local document changed; author and acceptance need review' }];
}

function githubReceiptEvents(config, item) {
  const receipt = JSON.parse(readFileSync(item.path, 'utf8'));
  if (receipt.source !== 'GitHub connector' || !Array.isArray(receipt.commits)) throw new Error('Invalid GitHub receipt');
  const mappedRepo = config.sources.repositories.find(repo => repo.url === receipt.repositoryUrl);
  if (!mappedRepo) throw new Error('GitHub receipt has no registered repository');
  return receipt.commits.map(commit => {
    if (!/^[a-f0-9]{40}$/.test(commit.hash) || !Array.isArray(commit.paths) || !/^https:\/\/github\.com\//.test(commit.url)) throw new Error('Malformed GitHub commit receipt');
    const mapped = mappedRepo.taskMap.filter(task => commit.paths.some(path => task.paths?.some(prefix => path === prefix || path.startsWith(prefix.endsWith('/') ? prefix : `${prefix}/`))));
    const actorMatches = config.contributors.some(person => person.email.toLowerCase() === commit.authorEmail?.toLowerCase());
    return { id: `git:${commit.hash}`, kind: 'code', projectId: config.project.id, title: commit.title, actor: { name: commit.authorName, email: commit.authorEmail, basis: 'Git commit metadata cross-checked with GitHub connector' }, occurredAt: commit.occurredAt, source: { url: commit.url, version: commit.hash, paths: commit.paths }, tasks: mapped.map(task => task.title), state: mapped.length ? 'Working' : 'Held', qa: 'Not run', review: actorMatches && mapped.length ? 'Source-linked' : 'Needs review', reason: !actorMatches ? 'Contributor is absent from the registered pilot roster' : !mapped.length ? 'No mapped task for changed paths' : null };
  });
}

export function collect(config) {
  const events = [...config.sources.repositories.flatMap(repo => commitEvents(config, repo)), ...config.sources.documents.flatMap(item => documentEvents(config, item)), ...(config.sources.githubReceipts ?? []).flatMap(item => githubReceiptEvents(config, item))];
  const unique = new Map(events.map(event => [event.id, event]));
  return [...unique.values()].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || a.id.localeCompare(b.id));
}

export function makeModel(config, events, previous = null) {
  const accepted = events.filter(event => event.review === 'Source-linked');
  const held = events.filter(event => event.review !== 'Source-linked');
  const sourceDigest = sha(JSON.stringify(events.map(event => [event.id, event.source.version, event.review, event.state, event.tasks, event.qa])));
  const sameBuild = previous?.schema === 1 && previous.project?.id === config.project.id && previous.person?.email === config.person.email && previous.sourceDigest === sourceDigest;
  return {
    schema: 1,
    project: { id: config.project.id, name: config.project.name, confluenceUrl: config.project.confluenceUrl ?? null },
    person: { name: config.person.name, email: config.person.email },
    contributors: config.contributors.map(person => ({ name: person.name, email: person.email })),
    generatedAt: sameBuild ? previous.generatedAt : new Date().toISOString(),
    sourceDigest,
    accepted,
    held,
    limits: ['A local contributor registry and Git author metadata are source evidence, not company account verification or Owners membership.', 'A code change can mean Working; Done and Released require reviewed acceptance.', 'Personal previews must stay local until the host enforces per-person access.', 'This local build does not write to Confluence, AdaCities, GitHub or Jira.']
  };
}

function eventList(events, empty) {
  if (!events.length) return `<p class="empty">${safeText(empty)}</p>`;
  return `<ol class="events">${events.map(event => `<li><div class="event-top"><span class="badge">${safeText(event.state)}</span><time datetime="${safeText(event.occurredAt)}">${safeText(new Date(event.occurredAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }))}</time></div><h3>${safeText(event.title)}</h3><p>${safeText(event.kind === 'code' ? `Code by ${event.actor.name}` : `Document: ${event.actor.basis}`)}${event.tasks.length ? ` · ${safeText(event.tasks.join(', '))}` : ''}</p>${safeUrl(event.source.url) ? `<a href="${safeText(event.source.url)}" target="_blank" rel="noopener noreferrer">View source</a>` : `<span class="source-version">Source version ${safeText(event.source.version.slice(0, 12))}</span>`}</li>`).join('')}</ol>`;
}

function page(config, model, view, person = config.person) {
  const personal = view === 'personal';
  const title = personal ? `${person.name} · updates` : `${config.project.name} · pod update`;
  const items = personal ? model.accepted.filter(event => event.actor.email.toLowerCase() === person.email.toLowerCase()) : model.accepted;
  const held = personal ? model.held.filter(event => event.actor?.email?.toLowerCase() === person.email.toLowerCase()) : model.held;
  const other = personal ? 'This view includes only source-linked work attributed to this person.' : 'This project view includes source-linked work across contributors.';
  const links = `<a href="personal.html" ${personal ? 'aria-current="page"' : ''}>My updates</a>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeText(title)}</title><style>:root{font-family:Inter,ui-sans-serif,system-ui,sans-serif;color:#201f25;background:#f8f7fa}*{box-sizing:border-box}body{margin:0}main{max-width:900px;margin:auto;padding:28px 20px 80px}header{display:flex;gap:16px;justify-content:space-between;align-items:center;flex-wrap:wrap;padding:16px 0 28px;border-bottom:1px solid #dedbe5}nav{display:flex;gap:16px;flex-wrap:wrap}a{color:#6042c8}h1{font-size:clamp(34px,5vw,54px);line-height:1.08;letter-spacing:-.04em;margin:34px 0 12px}h2{font-size:23px;margin:35px 0 14px}h3{font-size:17px;margin:10px 0 6px}p{line-height:1.5}.lead{font-size:18px;max-width:650px;color:#514d58}.panel{background:#fff;border:1px solid #e2dfe8;border-radius:16px;padding:18px 20px;margin-top:28px}.events{list-style:none;padding:0;margin:0;display:grid;gap:12px}.events li{border:1px solid #e7e4ec;border-radius:12px;padding:17px}.event-top{display:flex;justify-content:space-between;gap:12px;color:#67616e;font-size:14px}.badge{border-radius:999px;background:#f2edff;color:#5335ad;padding:4px 10px;font-weight:650}.empty{color:#67616e}.source-version{font-size:14px;color:#67616e}.held{border-color:#e2d5ad;background:#fffcf3}.held summary{cursor:pointer;font-weight:650}.held li{background:#fff}footer{padding-top:30px;font-size:14px;color:#67616e}@media(max-width:560px){main{padding:18px 14px 56px}.panel{padding:16px}nav{width:100%;justify-content:flex-start}h1{margin-top:28px}}</style></head><body><main><header><strong>Virtual PM · local pilot</strong><nav><a href="pod.html" ${!personal ? 'aria-current="page"' : ''}>Pod</a>${links}</nav></header><h1>${safeText(title)}</h1><p class="lead">${safeText(other)} This page was built locally from the project’s actual registered sources.</p><section class="panel" aria-labelledby="activity-title"><h2 id="activity-title">Recorded work</h2>${eventList(items, 'No source-linked work has been recorded for this view yet.')}</section><details class="panel held"><summary>Needs review · ${held.length}</summary><p>These items are held out of the main update until their ownership or task mapping is confirmed.</p>${eventList(held, 'No held items.')}</details><section class="panel"><h2>Project knowledge</h2><p>${config.project.confluenceUrl ? `<a href="${safeText(config.project.confluenceUrl)}" target="_blank" rel="noopener noreferrer">Open the Virtual PM Confluence home</a>` : 'No Confluence home registered.'}</p><p>The local Confluence update draft is available for review. No live page was changed by this build.</p></section><footer>Source digest ${safeText(model.sourceDigest.slice(0, 12))} · Built ${safeText(new Date(model.generatedAt).toLocaleString('en-US'))} · Local preview</footer></main></body></html>`;
}

export function render(config, model) {
  mkdirSync(config.output, { recursive: true });
  // Older local builds generated every contributor's page in one folder. Remove
  // only files carrying that exact generated filename and page signature.
  for (const name of readdirSync(config.output).filter(name => /^person-[a-f0-9]{12}\.html$/.test(name))) {
    const path = join(config.output, name);
    const content = readFileSync(path, 'utf8');
    if (content.startsWith('<!doctype html><html lang="en">') && content.includes('Virtual PM · local pilot') && content.includes('Local preview')) unlinkSync(path);
  }
  const files = {
    'model.json': `${JSON.stringify(model, null, 2)}\n`,
    'pod.html': page(config, model, 'pod'),
    'personal.html': page(config, model, 'personal'),
    'index.html': `<meta http-equiv="refresh" content="0;url=pod.html"><a href="pod.html">Open the local pod preview</a>`,
    'confluence-update.html': `<h2>Proposed project checkpoint</h2><p>Local draft only. Review against the current Confluence version before any write.</p><ul>${model.accepted.map(event => `<li>${safeText(event.title)} — ${safeText(event.state)}. ${safeUrl(event.source.url) ? `<a href="${safeText(event.source.url)}">Source</a>.` : `Source version ${safeText(event.source.version.slice(0, 12))}.`} QA: ${safeText(event.qa)}. No completion claim.</li>`).join('')}</ul><p>${model.held.length} item(s) held for attribution or mapping review. They must not appear as verified progress.</p>`
  };
  for (const [name, content] of Object.entries(files)) {
    const destination = join(config.output, name);
    if (!existsSync(destination) || readFileSync(destination, 'utf8') !== content) writeFileSync(destination, content);
  }
  return files;
}

export { safeText };

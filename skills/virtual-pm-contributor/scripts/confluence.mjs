import { createHash } from 'node:crypto';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const safeUrl = value => typeof value === 'string' && /^https:\/\/[^\s<>"']+$/i.test(value) ? value : null;

// This creates a version-bound proposal. The caller must read the current
// Confluence page again immediately before applying it and use the page's
// optimistic version/snapshot token. No network write happens here.
export function prepareConfluenceCheckpoint(page, model) {
  if (!page || !/^\d+$/.test(String(page.id ?? '')) || !/^(?:v|d\d+):\d+$/.test(String(page.snapshotToken ?? '')) || typeof page.body !== 'string') {
    throw new Error('A current Confluence page ID, version token and HTML body are required');
  }
  if (!model || model.schema !== 1 || !/^[a-f0-9]{64}$/.test(model.sourceDigest ?? '')) throw new Error('A valid evidence model is required');
  const digest = model.sourceDigest;
  const marker = `data-virtual-pm-digest="${digest}"`;
  if (page.body.includes(marker)) return { changed: false, pageId: String(page.id), snapshotToken: page.snapshotToken, sourceDigest: digest };
  const rows = model.accepted.map(event => {
    const href = safeUrl(event.source?.url);
    const link = href ? `<a href="${escapeHtml(href)}">source</a>` : `source version ${escapeHtml(String(event.source?.version ?? '').slice(0, 12))}`;
    return `<li><strong>${escapeHtml(event.title)}</strong> — ${escapeHtml(event.state)}; ${link}; QA: ${escapeHtml(event.qa)}. Contributor: ${escapeHtml(event.actor?.name)}. Completion remains unverified.</li>`;
  }).join('');
  const checkpoint = `<section ${marker}><h3>Virtual PM evidence checkpoint</h3><p>Source digest ${digest.slice(0, 12)}. ${model.accepted.length} source-linked item(s); ${model.held.length} held for review. This records observed work, not release or completion.</p>${rows ? `<ul>${rows}</ul>` : '<p>No source-linked work yet.</p>'}</section>`;
  const body = `${page.body}\n${checkpoint}`;
  return { changed: true, pageId: String(page.id), snapshotToken: page.snapshotToken, sourceDigest: digest, body, bodyHash: createHash('sha256').update(body).digest('hex') };
}

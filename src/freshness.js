/**
 * Freshness scoring — pure functions, no Forge dependency.
 * Unit-testable with `node --test test/`.
 */

/** Whole days between an ISO date string and now (default: now). */
export function ageDays(isoDate, now = new Date()) {
  const then = new Date(isoDate);
  if (Number.isNaN(then.getTime())) return null;
  return Math.max(0, Math.floor((now - then) / 86_400_000));
}

/**
 * Freshness score 0–100.
 * - Age dominates: >365d caps at ~20, <30d starts at 90.
 * - Each version is a small bonus (living docs get edited); recent
 *   comments are a small bonus too (people still talk about it).
 */
export function freshnessScore({ ageDays: age, versionCount = 1, commentCount = 0 }) {
  if (age === null || age === undefined) return null;
  let score = age <= 30 ? 90 : age <= 90 ? 75 : age <= 180 ? 55 : age <= 365 ? 35 : 20;
  score += Math.min(10, (versionCount - 1) * 2);
  score += Math.min(5, commentCount);
  return Math.max(0, Math.min(100, Math.round(score)));
}

export function freshnessVerdict(score) {
  if (score === null || score === undefined) return 'unknown';
  if (score >= 70) return 'fresh';
  if (score >= 40) return 'review';
  return 'stale';
}

/** Cutoff date (YYYY/MM/DD, CQL format) for "not modified in N days". */
export function cutoffDate(olderThanDays, now = new Date()) {
  const d = new Date(now.getTime() - olderThanDays * 86_400_000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}/${m}/${day}`;
}

/** Strip Confluence storage-format HTML down to readable plain text. */
export function stripHtml(html = '') {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Find Jira issue keys (e.g. PROJ-123) mentioned in text. */
export function extractIssueKeys(text = '') {
  const keys = text.match(/\b[A-Z][A-Z0-9]{1,9}-\d+\b/g) || [];
  return [...new Set(keys)];
}

/**
 * Join a Confluence search `_links.base` (e.g.
 * `https://<site>.atlassian.net/wiki`) and a page `_links.webui` (e.g.
 * `/spaces/KEY/pages/123/Title`) into a full page URL. Tolerates a webui
 * that already carries the `/wiki` prefix so the segment is never doubled.
 * Returns undefined when either part is missing.
 */
export function pageUrl(base, webui) {
  if (!base || !webui) return undefined;
  const joined = `${base.replace(/\/$/, '')}${webui.startsWith('/') ? '' : '/'}${webui}`;
  return joined.replace(/\/wiki\/wiki\//, '/wiki/');
}

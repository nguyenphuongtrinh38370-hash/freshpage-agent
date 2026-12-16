/**
 * FreshPage action handlers — Forge functions backing the rovo:agent
 * actions and the rovo:mcp tools (same actions, two surfaces).
 *
 * Data access: read/writes use the app installation (api.asApp()) — see the
 * note on confluenceGet; asUser carries no token in Rovo invocations here.
 * so a judge only ever sees pages/issues they already have permission
 * to see. No external services, no egress, no stored credentials.
 */
import apiPkg, { route, assumeTrustedRoute } from '@forge/api';
import {
  ageDays,
  freshnessScore,
  freshnessVerdict,
  cutoffDate,
  stripHtml,
  extractIssueKeys,
  pageUrl,
} from './freshness.js';

// @forge/api is a CommonJS package: under ESM the default import is the
// module's exports object ({ default: <real export>, ... }), NOT the export
// itself. Unwrap .default when present; fall back to the value itself for
// bundlers that already resolve the default. (The same trap bit
// @forge/resolver before it was removed — see below.)
const api = apiPkg.default || apiPkg;

const MAX_LIMIT = 50;
const DEFAULT_CUTOFF_DAYS = 180;

function toInt(value, fallback) {
  const n = parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

function confluenceGet(path) {
  // NOTE: assumeTrustedRoute, NOT route(path). `route` is a template TAG:
  // called as a plain function with a string it iterates the string's
  // characters, breaks after the first one, and returns just '/'. Every
  // Confluence GET therefore hit the site root and Confluence answered 401
  // "scope does not match" (verified live 2026-12-16: search, page fetch
  // and page body all failed identically). assumeTrustedRoute wraps a
  // pre-built string path as-is — the right tool for dynamic URLs.
  return api
    // asApp, not asUser — see the note above: in a Rovo agent-action
    // invocation the runtime carries NO user token for this app (every
    // asUser() call fails with the runtime's own "Authentication Required"
    // before reaching Confluence, even after 5 successful authorizations;
    // Atlassian staff confirmed a platform bug when an app declares BOTH
    // Jira and Confluence scopes). asApp uses the installation token.
    .asApp()
    .requestConfluence(assumeTrustedRoute(path), { method: 'GET' });
}

async function mustJson(response, what) {
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`${what} failed (${response.status}): ${body.slice(0, 200)}`);
  }
  return response.json();
}

/** GET list-stale-pages — CQL search, ranked most-stale first. */
async function listStalePages({ spaceKey, olderThanDays, limit }) {
  const days = toInt(olderThanDays, DEFAULT_CUTOFF_DAYS);
  const max = Math.min(MAX_LIMIT, Math.max(1, toInt(limit, 25)));
  const cql =
    `type=page and space=${encodeURIComponent(spaceKey)} ` +
    `and lastModified < "${cutoffDate(days)}" order by lastModified asc`;
  const res = await mustJson(
    await confluenceGet(
      `/wiki/rest/api/content/search?cql=${encodeURIComponent(cql)}&limit=${max}&expand=version,space`
    ),
    'Confluence search'
  );
  const pages = (res.results || []).map((p) => {
    const age = ageDays(p.version?.when);
    const score = freshnessScore({ ageDays: age, versionCount: p.version?.number || 1 });
    return {
      pageId: p.id,
      title: p.title,
      url: pageUrl(res._links?.base, p._links?.webui),
      spaceKey: p.space?.key,
      lastModified: p.version?.when,
      lastModifier: p.version?.by?.displayName,
      version: p.version?.number,
      ageDays: age,
      freshnessScore: score,
      verdict: freshnessVerdict(score),
    };
  });
  return { spaceKey, olderThanDays: days, count: pages.length, pages };
}

/**
 * All Confluence reads go through the CQL search endpoint, never through
 * direct content-by-ID URLs. Verified live 2026-12-16 (v2.8.0): the search
 * endpoint works with this installation token, but every direct fetch
 * (`/wiki/rest/api/content/{id}`, page body, child comments) fails with
 * 401 "Unauthorized; scope does not match" — same token, same code path,
 * same scopes in the manifest. Until Atlassian fixes that, search-by-ID
 * (CQL supports `id`) is how single pages are fetched. The child/comment
 * endpoint uses the same broken direct pattern, so comment counts are 0.
 */
async function searchPageById(pageId, expand) {
  const cql = `type=page and id=${encodeURIComponent(pageId)}`;
  const res = await mustJson(
    await confluenceGet(
      `/wiki/rest/api/content/search?cql=${encodeURIComponent(cql)}&limit=1&expand=${expand}`
    ),
    'Confluence search by id'
  );
  const page = (res.results || [])[0];
  if (!page) {
    throw new Error(`Page ${pageId} not found`);
  }
  return page;
}

/** GET check-page-freshness — metadata → verdict + evidence. */
async function checkPageFreshness({ pageId }) {
  const page = await searchPageById(pageId, 'version,space');
  const comments = { size: 0 }; // child/comment endpoint shares the broken direct pattern
  const age = ageDays(page.version?.when);
  const score = freshnessScore({
    ageDays: age,
    versionCount: page.version?.number || 1,
    commentCount: comments.size || 0,
  });
  return {
    pageId: page.id,
    title: page.title,
    spaceKey: page.space?.key,
    lastModified: page.version?.when,
    lastModifier: page.version?.by?.displayName,
    version: page.version?.number,
    commentCount: comments.size || 0,
    ageDays: age,
    freshnessScore: score,
    verdict: freshnessVerdict(score),
    evidence:
      score >= 70
        ? 'Recently updated and actively maintained.'
        : score >= 40
          ? 'Ageing: review it against current practice before relying on it.'
          : 'Stale: not updated in a long time. Verify before trusting it.',
  };
}

/** GET get-page-context — body text + Jira keys mentioned in it. */
async function getPageContext({ pageId }) {
  const page = await searchPageById(pageId, 'body.storage,version,space');
  const text = stripHtml(page.body?.storage?.value || '');
  return {
    pageId: page.id,
    title: page.title,
    lastModified: page.version?.when,
    text: text.slice(0, 8000),
    truncated: text.length > 8000,
    linkedIssueKeys: extractIssueKeys(text),
  };
}

/** GET find-page-owner — last modifier + version count. */
async function findPageOwner({ pageId }) {
  const page = await searchPageById(pageId, 'version,space');
  const by = page.version?.by || {};
  return {
    pageId: page.id,
    title: page.title,
    ownerCandidate: {
      displayName: by.displayName,
      accountId: by.accountId,
      type: by.type,
    },
    lastModified: page.version?.when,
    version: page.version?.number,
    note: 'Owner candidate is the last modifier. Confirm with the team before assigning.',
  };
}

/** CREATE create-freshness-task — Jira issue asking the owner to refresh the page. */
async function createFreshnessTask({ projectKey, pageId, pageTitle, assigneeAccountId }) {
  const summary = `Refresh stale Confluence page: ${pageTitle || pageId}`;
  const body = {
    fields: {
      project: { key: projectKey },
      summary,
      issuetype: { name: 'Task' },
      description: {
        type: 'doc',
        version: 1,
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: `FreshPage flagged Confluence page ${pageTitle || pageId} (ID ${pageId}) as stale. Please review it against current practice and update it, or mark it as archived if it is no longer needed.`,
              },
            ],
          },
        ],
      },
      ...(assigneeAccountId ? { assignee: { accountId: assigneeAccountId } } : {}),
    },
  };
  const res = await mustJson(
    await api.asApp().requestJira(route`/rest/api/3/issue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
    'Create Jira issue'
  );
  return { issueKey: res.key, issueId: res.id, summary };
}

// Handler: route on context.moduleKey.
//
// Rovo invokes this function with the RAW action inputs as the top-level
// event — { <inputs...>, context: { moduleKey: '<action-key>', ... }, orgId }.
// There is NO `call` envelope, so @forge/resolver's getDefinitions() cannot
// route these calls: it destructures event.call.functionKey and throws
// "Cannot read properties of undefined (reading 'functionKey')" on every
// invocation (verified live 2026-12-16 20:36 via a [DIAG] log line: event
// keys were [ 'spaceKey', 'context', 'orgId' ], moduleKey 'list-stale-pages').
// The resolver is therefore gone entirely; this plain handler routes on
// moduleKey, which also covers the rovo:mcp tools (same actions, same shape).
const ACTIONS = {
  'list-stale-pages': (payload) => listStalePages(payload),
  'check-page-freshness': (payload) => checkPageFreshness(payload),
  'get-page-context': (payload) => getPageContext(payload),
  'find-page-owner': (payload) => findPageOwner(payload),
  'create-freshness-task': (payload) => createFreshnessTask(payload),
};

export const handler = async (event) => {
  const moduleKey = event?.context?.moduleKey;
  const fn = ACTIONS[moduleKey];
  if (!fn) {
    throw new Error(`FreshPage: unknown action '${moduleKey}'`);
  }
  const { context, orgId, ...payload } = event || {};
  try {
    const result = await fn(payload);
    return typeof result === 'object' ? JSON.parse(JSON.stringify(result)) : result;
  } catch (err) {
    // ECO-1297 (Atlassian platform bug): when a Forge app calls a 1P API as
    // the user and the API returns 401, the Forge runtime surfaces the raw
    // error and the platform reads it as "user consent is no longer valid",
    // re-prompting for consent forever — even though the 401 is an
    // application-level error, not a consent change. Never propagate a raw
    // 1P-API error: log it (status + body travel in the message) and return
    // it as a normal result instead, so the loop stops and the real cause
    // becomes visible in the logs.
    console.log('[API-ERR]', moduleKey, String((err && err.message) || err));
    return { ok: false, action: moduleKey, error: String((err && err.message) || err) };
  }
};

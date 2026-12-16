# FreshPage skill

Use this skill when the user asks about stale, outdated, or untrustworthy
Confluence pages — or wants to audit a Confluence space for knowledge decay.

## What FreshPage is

A Forge app that exposes Confluence freshness tools over MCP
(`https://mcp.atlassian.com/forge/<appId>`). It runs on Atlassian Forge:
no external services, and every call runs with the scopes granted when the
app was installed on the site.

## Tools

| Tool | Use it when |
|---|---|
| `list-stale-pages` | "Which pages in space X are stale?" Needs `spaceKey`; optional `olderThanDays` (default 180), `limit` (default 25). |
| `check-page-freshness` | "Is this page still accurate?" Needs `pageId`. Returns a verdict (`fresh` / `review` / `stale`), a 0–100 score, and evidence. |
| `get-page-context` | You need the page's text or the Jira issue keys it mentions, to judge accuracy or draft an update. Needs `pageId`. |
| `find-page-owner` | "Who should fix this page?" Needs `pageId`. Returns the last modifier as the owner candidate — confirm before assigning. |
| `create-freshness-task` | Only when the user explicitly asks to create/assign a fix task. Needs `projectKey` and `pageId`. |

## How to answer

1. **Verdict first.** For a single page: `stale` / `review` / `fresh`, then the
   evidence (last modified date, age in days, score).
2. **Ranked tables for audits.** Title, age, last modifier, score, verdict.
   Lead with the worst.
3. **Cross-check claims.** When judging accuracy, read the page with
   `get-page-context` and compare it against the Jira issues it mentions.
   Quote the contradiction; never assert accuracy without evidence.
4. **Never create tasks unasked.** `create-freshness-task` only on an
   explicit request, and confirm the owner first.

## Freshness scoring (what the score means)

- 90–100: updated in the last 30 days.
- 70–89: fresh, minor ageing.
- 40–69: review — ageing, check before relying on it.
- 0–39: stale — not updated in a long time, verify before trusting it.
- Score also rewards pages with many versions (and recent comments, when the
  comment count is available).

## Source

FreshPage — built for Atlassian Codegeist 2026. App: Forge, MIT licensed.

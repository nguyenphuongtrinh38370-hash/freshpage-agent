# FreshPage — Confluence knowledge-freshness agent

A Forge app for **Atlassian Codegeist 2026** (https://codegeist2026.devpost.com/).

**One-line pitch:** A Rovo Agent that tells business teams which Confluence pages are stale,
whether a page is still true, and who should fix it — with the same tools also
exposed over MCP so Claude Code / Cursor can use them.

- Category: **Apps for Business Teams**
- Bonus targets: **Best Agents** (`rovo:agent`) + **Best app with Atlassian MCP** (`rovo:mcp`)
- Stretch bonus: **Best apps with Teamwork Graph integration** (page-owner lookup) — NOT implemented, do not claim it

> ✅ **Prize eligibility — confirmed in writing.** Devpost's Janet Fang replied
> 2026-12-16: legal residents of mainland China are eligible; winners are paid
> via PayPal, Payoneer or Wise, must complete a W-8BEN and sign a winner
> affidavit, and cover wiring/currency-exchange fees.

## Status

**v2.9.0 deployed and live** (2026-12-16), installed on the Codegeist demo site
(https://one-atlas-nzrw.atlassian.net). Rovo Chat live test passed **5/5 steps**
on 2026-12-16: 13 stale pages found in the ENGS space, How-to article judged
stale (1,287 days untouched, score 20/100), owner Alana Grant, Jira task
ENGS-30 created and assigned to her.

## Try it (judges)

1. Install FreshPage on a Rovo-activated site. The free Codegeist demo site works:
   `forge site provision` (90 days, Rovo Enterprise, $0 — no trial, no card).
   The install link is on the [Devpost project page](https://codegeist2026.devpost.com/).
2. In Rovo Chat, pick @FreshPage and ask: "Which pages in the ENGS space are stale?"
3. Follow the loop: check one page ("Is the How-to article page still accurate?"),
   find its owner ("Who should update this page?"), then create the Jira task
   ("Draft the update and create a Jira task in ENGS assigned to the page owner").

## Project layout

```
freshpage-agent/
├── manifest.yml            # rovo:agent + rovo:mcp + actions + functions + scopes
├── package.json
├── prompts/
│   └── agent-prompt.md     # the Rovo agent's system prompt (resource)
├── skill.md                # open-source skill file for external MCP clients
└── src/
    ├── index.js            # action handlers (Forge functions)
    └── freshness.js        # pure scoring functions (unit-testable, no Forge deps)
```

## Setup (once Leona's Atlassian account is ready)

```bash
# 1. Prerequisites (already done on this machine)
node --version   # needs 22.23.4+ or 24.22.1+  (this machine: v24.22.1)
npm install -g @forge/cli   # installed: 16.1.0

# 2. Log in (Leona: create an API token at
#    https://id.atlassian.com/manage-profile/security/api-tokens)
forge login

# 3. Register the app and get a real app.id
#    (run inside this folder; keep the app.id it writes, then paste it
#    into manifest.yml replacing REPLACE-ME)
forge create --template rovo-agent-rovo   # then overwrite files with this scaffold
# — or —
forge register   # registers this scaffold as-is

# 4. Install dependencies, deploy, install on the free demo site
npm install
forge deploy -e development
forge install --demo-site -e development  # 装到 Codegeist 免费演示站点（Jira + Confluence）
forge tunnel   # hot reload while developing

# 5. Enable external MCP exposure (site admin):
#    Atlassian Administration → your site → Connected apps → FreshPage
#    → Details → Tools → enable. Endpoint: https://mcp.atlassian.com/forge/<appId>
```

## Rovo availability — free via the Codegeist demo site (Day 1)

Rovo is a paid feature on normal plans (Standard / Premium / Enterprise) and is
**not** on free-plan sites — but Codegeist gives every participant a **free,
pre-configured 90-day development site with Rovo Enterprise, Studio, and seeded
demo data** (see the hackathon's Devpost Resources page). Provision it free with:

```bash
forge site provision   # no trial, no card, no paid plan
```

Then confirm Rovo Chat is available on the site and install with
`forge install --demo-site`. **Do NOT open a Standard trial and do NOT add any
payment method** — if any step demands a card, stop and ask Leona. Full
verification of the free tier is in `../build-plan.md` §0, including the
guardrails (no Forge LLM calls — 0 free credits; no Containers; stay inside
the 200,000 GB-seconds/month Functions allowance; monitor Usage and charges).
The judges' test environment: the submission text tells judges to install on a
Rovo-activated site and points them at the same free demo-site path.

## Actions (Forge functions)

| Action key | Verb | What it does |
|---|---|---|
| `list-stale-pages` | GET | CQL search: pages in a space not modified since a cutoff date; returns title, URL, age, last modifier, freshness score |
| `check-page-freshness` | GET | Page metadata + version info → freshness verdict + evidence (comment count currently returns 0 — the Confluence comment endpoint is unavailable with this installation token) |
| `get-page-context` | GET | Page body text (stripped) + linked Jira issue keys, for the agent to draft update suggestions |
| `find-page-owner` | GET | Last modifier / top contributors of a page (owner candidate) |
| `create-freshness-task` | CREATE | Creates a Jira issue asking the owner to refresh a page |
| `get-teamwork-context` *(stretch)* | GET | Teamwork Graph: who works on issues linked to the page — needs TWG scopes, see TODO in manifest |

## Freshness scoring (`src/freshness.js`)

Pure functions, no Forge dependency — unit-testable with `npm test`:

- `ageDays(lastModified)` — days since last edit
- `freshnessScore({ ageDays, versionCount, commentCount })` — 0–100,
  `fresh` ≥ 70, `review` 40–69, `stale` < 40
- `freshnessVerdict(score)` — `fresh` / `review` / `stale`

## Demo script (for the <5 min video)

Verified live on the demo site, 2026-12-16. Real values only — nothing invented:

1. Rovo Chat: "Which pages in the ENGS space are stale?" → agent calls
   `list-stale-pages`, shows a ranked table (13 pages, all stale, worst first:
   How-to article, 1,287 days, score 20).
2. "Is the How-to article page still accurate?" → `check-page-freshness` +
   `get-page-context` → verdict `stale` with evidence (last edited 2023-06-07,
   placeholder template text only, score 20/100, no linked Jira issues).
3. "Who should update this page?" → owner candidate Alana Grant (last modifier);
   "Draft the update and create a Jira task in ENGS assigned to the page owner"
   → Jira issue ENGS-30 created, assigned to Alana Grant, priority Critical.
4. Claude Code (external MCP, after the site admin enables MCP exposure):
   same tools via `https://mcp.atlassian.com/forge/<appId>`
   — "audit the ENGS space" from the terminal.
5. (Stretch, NOT implemented) Teamwork Graph: "Who actually works on the topics
   in this page?" — do not claim this.

## License

MIT — see `LICENSE`.

# Handoff Notes — Hebanam

> **New name, 2026-12-26:** Posivio became **Hebanam**, Fulfulde for "get me". The maintainer chose it.
> - The site's address is `https://hebanam.fly.dev`. The old one passes assistants on and sends
>   people to the new one: see "The old address" in `docs/install.md`.
> - The approved records in `project/`, `RELEASE_NOTES.md` for v0.1.1 and the dated notes below keep
>   the old name. They record what was approved or done then.
> - Calendar reminders keep "@posivio" in their ID, so nobody gets a second reminder.
> - **The move is done.** The repository, the new app and its copied disk, and the old address were
>   switched on 2026-12-26. Checked live: the totals matched, pages at the old address open the same
>   page at the new one, and a new connection through the old link works, renews and signs out.
>   Not checked: a real assistant that was connected before the move.
> - To undo the last step, the old site's image was
>   `registry.fly.io/posivio:deployment-01MASQQBCCP2K0HW9QP3HTXR91` (v17).
> - Never delete the Fly app `posivio`, and never make a new repository called `posivio`: old links
>   depend on both.

> **New look, 2026-12-26:** the site wears the Hebanam brand. The maintainer chose a white page with
> cream panels; their brand files show a cream page with white panels.
> - `website/app/brand.css` holds the colours and fonts, and `website/logos/hebanam.svg` the logo. They
>   replace `project/design/system/tokens.css`, which stays as the approved record of the first look.
>   `server/src/numbers-page.ts` repeats four of the colours for the private numbers page.
> - Mint (1.5:1) and yellow (1.2:1) are too pale to read on a light page, so there they only decorate.
>   On a dark page or panel, mint is the colour of links and the main button.
> - Manrope has two weights, 400 and 700. It lacks letters of Fulfulde, Hausa, Yoruba and Igbo, and the
>   naira sign. Noto Sans fills those in, and loads only on a page that shows one. Both are cut down to
>   the letters in use; their licences are beside them in `website/public/fonts/`. A browser keeps a
>   font for a year, so a changed font needs a new file name.
> - Two choices differ from the brand files: the homepage headline is larger (72 px, not 56), and
>   sentences say "Hebanam" while the logo says "hebanam".
> - **The logo is "Open Horizon"** (2026-12-27), an "h" in two parts. It replaced "Open Gate", which could
>   read as an "F" and never went live. `website/public/` has the same symbol for browser tabs, phones
>   and assistants. Use the outlined files as they are: never retype, recolour or stretch the logo. The
>   whole logo needs 40 px of height, so screens under 350 px show only the symbol.
> - **A shared link shows a picture** (2026-12-27): `website/public/preview.png`, set in
>   `website/app/layout.js`. `website/public/social/` holds the pictures for the ten launch posts, because
>   the scheduling tool needs a public address for each. They carry dates, so remove them after the last
>   post (4 February 2027).
> - The maintainer asked for this logo on the site, but their brand files still list its artwork review
>   as open. Nobody has checked the name or the logo for trademarks.
> - The Claude Desktop file has no icon yet. Add one with its next release.

## Status: v0.1.1 published; HTTP transport with OAuth 2.1 + DCR **deployed** at https://hebanam.fly.dev/mcp and verified live; WorkBuddy agent test passed; Claude Desktop installation test deferred

## What this project is
An open-source MCP server that surfaces fellowships, grants, seminars, and events
to non-profits directly inside their AI agent (Claude first, then ChatGPT/Gemini),
with search + eligibility, direct application links, calendar reminders, and
application-success tips. Fully free, MIT-licensed, minimal budget.

## Decisions already made (do not re-litigate)
- Stack: Node.js + TypeScript, `@modelcontextprotocol/sdk`, stdio transport (Phase 1).
- Packaging: `@anthropic-ai/mcpb` → `manifest.json` → `mcpb pack` → `.mcpb` (Claude Desktop).
- Data: local JSON (`data/opportunities.json`), community-grown via PRs.
- License: MIT. Fully free, no paid tier.
- Scope order for search: global → africa → thematic → country → unknown.
- Phase 1 = local stdio (Claude/Cursor/Claude Code). Phase 2 = streaming-HTTP for
  ChatGPT/Gemini/website + OAuth DCR. Nothing hosted in Phase 1.

## Released vs. on main (2026-12-16)
- **[v0.1.1 desktop release](https://github.com/contactwaleedbello/posivio/releases/tag/v0.1.1)** (`f594ec4`): six local stdio tools. Inspector exercised all six on v0.1.0 and reproduced a refresh that erased a local save. In the unpacked v0.1.1 bundle, two successive refreshes kept 223 public entries plus one local test grant, without duplicates. The published download matched the tested bundle byte-for-byte. Installation inside Claude Desktop remains unverified.
- **HTTP transport with auth on `main`** (`73a9297`): `server/src/http.ts` + `server/src/auth.ts` now serve a read-only Streamable HTTP endpoint at `POST /mcp` protected by **OAuth 2.1 + Dynamic Client Registration** (self-contained in-process authorization server; auto-approves because the dataset is public/read-only; PKCE S256 enforced; `/register`, `/authorize`, `/token`, `/revoke`, protected-resource and authorization-server metadata). Adds `/health`, env-configurable `HOST`/`PORT`/`PUBLIC_URL`, CORS for browser clients, and deploy files (`Dockerfile`, `fly.toml`, `render.yaml`). `server/http-test.mjs` (17 assertions) verifies the full OAuth + MCP round-trip and local-save exclusion. Supersedes the loopback preview in `78c43f3`.
- **Live deployment (Fly.io, 2026-12-16):** app `posivio`, region `iad`, one `shared-cpu-1x` 256 MB machine (always on; ~$2.19/mo inside the Free plan's $5 credit). URL **https://posivio.fly.dev/mcp**. Verified against the live URL: `/health` → 200 `{ok:true, listings:223}`, unauthenticated `/mcp` → 401 with `resource_metadata="https://posivio.fly.dev/.well-known/oauth-protected-resource/mcp"`, Fly health check passing, and a full OAuth round-trip (metadata → DCR → PKCE authorize → token → initialize → tools/list [3 read-only tools] → search_opportunities). Deploy gotchas fixed in the deployed code: Fly health checks reach the machine over IPv6, so `fly.toml` sets `HOST="::"` (dual-stack), and host-header validation is only applied on loopback (the health checker uses the raw machine IP as `Host`).
- **Website:** `website/` is a static Next.js 16 export, rebuilt on 2026-12-24 to the approved design: `/`, `/install/`, `/browse/`, one page for each of the 223 listings, and a not-found page. `scripts/finish.mjs` removes the framework's own scripts after the build, so every page is one file (Browse is 66 KB compressed, other pages about 10 KB). `scripts/site.js` runs the search, the copy buttons and the day counts. `npm run check` tests the result in a browser, and `npm test` checks that a broken listings file stops the build. **Not deployed yet.**
- **Dataset:** `data/opportunities.json` contains 223 listings: 47 curated, 16 from Grants.gov, 80 from UK Find a Grant, and 80 from six RSS feeds. Scopes: 30 global, 25 Africa, 8 thematic, 137 country, 23 unknown. These are listing counts, not verified open calls. The collector runs separately; only optional Gemini extraction requires a key. After each collection, run `npm run check` in `collector/` to compare government listings with their official pages, then build the website again.

## Agent test (WorkBuddy, 2026-12-16)
- Installed the local stdio server as a WorkBuddy custom connector (`~/.workbuddy-ai/mcp.json`, absolute nvm node path, `OPPORTUNITIES_DATA_PATH` pointed at a scratch copy of the dataset so the repo file stays clean) and trusted it.
- All six tools passed through the agent: search (education grants, scope-prioritized), get details (WISE Prize for Education), tips, schedule (`esero-uk` → valid `.ics` with 3 VALARM triggers + Google Calendar link), save (test grant → PR snippet), and refresh ("Refreshed 223 remote opportunities; kept 1 local saves. Total: 224.").
- Observed for follow-up: free-text search is loose (unrelated results ranked below exact matches); one Grants.gov entry has an empty `organization` field.

## Tools (6 total, all working)
1. `search_opportunities` (filters + scope priority)
2. `get_opportunity` (eligibility + application information or a labeled source listing)
3. `save_opportunity` (append locally + PR snippet)
4. `schedule_application` (`.ics` with reminder alarms; Google Calendar link opens an event template)
5. `get_application_tips` (curated by type + theme)
6. `refresh_data` (current source defaults to GitHub and preserves local saves; v0.1.0 requires a URL and replaces the file)

## Build artifacts (in this folder)
- `hebanam.mcpb` — the packaged Claude Desktop extension (gitignored).
- `server/build/` — compiled JS (gitignored).
- `server/node_modules/` — deps (gitignored).

## Commands
- Build server: `cd server && npm install && npm run build`
- Test tools (stdio): `cd server && node smoke-test.mjs`
- Test HTTP auth + MCP: `cd server && npm run test:http`
- MCP Inspector (GUI): `cd server && npm run inspect`
- Run HTTP server after building: `cd server && npm run start:http`; listens on `http://127.0.0.1:3000/mcp` (`HOST`, `PORT`, `PUBLIC_URL` override; `PUBLIC_URL` must be the public HTTPS URL when deployed).
- Package `.mcpb`: `cd server && npm run package`
- Run (Claude Code): `claude mcp add hebanam -- node "$PWD/server/build/index.js"`

## Where to resume
1. **Address:** https://hebanam.fly.dev/mcp (Fly.io app `hebanam`; redeploy with `fly deploy --ha=false` from the repo root after `export PATH="$HOME/.fly/bin:$PATH"`). If the machine is ever replaced, a stuck health check usually means a lease held by an old deploy: wait for the lease to expire, `fly machine destroy <id> --force`, then deploy fresh.
2. **Next milestone:** compare the live dataset with `data/opportunities.json`, then deploy the website with the server (steps in `docs/install.md`, "Deploy"). The HTTP server serves the website at `/` beside the connector (`server/src/website.ts`) and the `Dockerfile` builds it, so one `fly deploy` updates both; then finish platform checks — Claude custom connector test in chat (added, awaiting token reset), ChatGPT custom MCP access, Gemini Connected Apps eligibility. Keep the local stdio client available.
3. **Still deferred by the maintainer:** install the released `.mcpb` in Claude Desktop and try search → eligibility → tips → calendar export in chat. The stdio agent path is already verified (WorkBuddy test above); only the packaged `.mcpb` install in Claude Desktop remains unverified.

## Important notes
- **Seed data is illustrative:** deadlines/eligibility MUST be verified on the
  official portal before relying on them.
- **Data path:** `OPPORTUNITIES_DATA_PATH` env var overrides the default; the bundle
  sets it to `${__dirname}/data/opportunities.json` in `manifest.json`.
- **`save_opportunity`** writes to the data file. If the installed bundle's directory
  is read-only (macOS sandbox), point `OPPORTUNITIES_DATA_PATH` at a writable path.
- **Node is not on PATH by default** — it lives in nvm (`~/.nvm/versions/node/v26.15.0`).
  `server/scripts/package.sh` auto-sources nvm; for manual commands, run
  `export PATH="$HOME/.nvm/versions/node/v26.15.0/bin:$PATH"` first.

## Key reference
- Full plan (schema, tool specs, roadmap, acceptance criteria): `PLAN.md`

# Islami Jindegi: web

The web app of **ইসলামী যিন্দেগী**: the public site, the readers (books, hadith, Quran) and the admin dashboard.
It talks to the Rust API (`../islami-jindegi-rust-api`).

SvelteKit 3 · Svelte 5 (runes) · Tailwind CSS 4 · `adapter-node` · pnpm.

## Run

```bash
pnpm install
cp .env.example .env     # PUBLIC_API_URL etc.
pnpm dev                 # http://localhost:5173
pnpm check               # svelte-check (types + a11y)
pnpm build && pnpm start # production server on :3000 (PORT / HOST to change)
```

The API's CORS list allows `localhost:3000`, so test pages whose browser code calls the API directly (list filters,
infinite scroll, audio, the whole admin) on the production server at port 3000, not on `pnpm dev`.

## Configuration

Read **when the server starts**, not baked in at build time: changing one only needs a restart. Declared in `src/env.ts`.

| Variable                  | Purpose                                                                       |
| ------------------------- | ----------------------------------------------------------------------------- |
| `PUBLIC_API_URL`          | API base URL (what browsers call)                                             |
| `PUBLIC_SITE_URL`         | canonical origin (sitemaps, canonical / Open Graph URLs)                      |
| `PUBLIC_NOINDEX`          | `1` to make robots, sitemap and meta all noindex (unset in production)        |
| `PUBLIC_GOOGLE_CLIENT_ID` | Google OAuth client id of the admin sign-in button                            |
| `COMPRESS`                | `0` to skip in-process brotli/gzip when a reverse proxy already compresses    |
| `API_INTERNAL_URL`        | optional: API base for server-side calls on the host network (see below)      |
| `SLOW_PAGE_MS`            | responses at least this slow (ms) get a `web.slow` log line; default 1000, 0 off |

`API_INTERNAL_URL` (e.g. `http://ij-backend:8080`) lets the server reach the API over the container network without
going out through the public edge. Each server-side call then carries the visitor's IP as `x-client-ip`, so the API
rate-limits per visitor and not per web server. Unset, the server uses `PUBLIC_API_URL`. Browsers always use
`PUBLIC_API_URL`, because the container network is not reachable from outside.

## URLs and SEO

- `/` and any un-prefixed path → `308 /bn/...` (no `Accept-Language` sniffing); the old Ember URLs (`/duas`, `/bayans`,
  `/contact-us`, `/donation`, `/madrasahs`) redirect too (`src/lib/server/redirects.ts`, applied in `hooks.server.ts`).
- Head metadata is returned as `seo` from each `load` (`buildSeo` in `src/lib/seo.ts`) and rendered once by
  `src/lib/components/Seo.svelte`: title, description, canonical, hreflang (only for the two translated paths),
  Open Graph, JSON-LD. Bangla-only content canonicalises `/en/...` to `/bn/...`.
- `/sitemap.xml` + `/sitemaps/<section>-<n>.xml` (hourly cache; a failing API never publishes a truncated file),
  `/robots.txt`, `/manifest.webmanifest`, `/sw.js` (no-store), `/.well-known/*`.
- The admin (`/{bn,en}/admin/**`) is client-rendered and always answers with `X-Robots-Tag: noindex, nofollow`.

## Architecture

```
src/
  env.ts, params.ts, hooks.server.ts   env vars, [locale]/[staticpage]/[section] matchers, redirects/headers/compression
  messages/{bn,en}/*.json              UI strings per namespace
  routes/[locale=locale]/
    (public)/…                         pages with header + footer
    (reader)/…                         full-height readers (books, hadith, Quran): header only
    admin/…                            the dashboard (ssr = false, see below)
  lib/
    i18n/, server/i18n.ts              tiny i18n: pages ship only the message namespaces they use
    server/                            API client + SWR cache, list/detail loaders, sitemap, image cache
    components/{ui,shared,browser,…}   Popover, Modal, Overlay, list/detail engine, filters, share toolbar
    modules/<feature>/                 articles, bayan, masail, malfuzat, dua, news, madrasah, books, hadith, quran, …
    storage/                           localStorage-backed reactive state (bookmarks, last read, fonts)
    admin/                             everything of the dashboard (never imported by public code, except AdminEditButton)
```

- **i18n**: `+page.server.ts` returns `msgs: loadMessages(locale, 'Namespace')`; components call `useT('Namespace')`.
  The header/footer namespaces come from the layout (`chrome`). Links are built with `localePath()`. ICU `{n, plural, …}`
  and `{n, number}` are supported by `interpolate` (`src/lib/i18n/index.ts`).
- **List/detail pages** (articles, bayan, masail, malfuzat, dua, books) share one engine in
  `src/lib/components/browser/` (`ListBrowser`, `ListState`): a module only supplies a `BrowserConfig` and its
  row/detail snippets. Filters update the URL in place (shallow routing) and refetch from the API; every page of
  the catalogue is also a real server-rendered URL with a crawlable pager. `snapshot` restores the loaded list when
  navigating back.
- **Data caching**: `src/lib/server/cache.ts` is an in-process stale-while-revalidate cache; repeat requests take a few
  milliseconds.
- **Images**: `/api/img?url=&w=` resizes CMS images to WebP with `sharp` (host allow-list, in-memory LRU, immutable cache
  headers); `<Img>` builds the `srcset`.
- **PDF reader**: `pdfjs-dist` directly (canvas + text layer), loaded on demand. PDFs go through `/api/pdf`.

### Admin dashboard

`routes/[locale=locale]/admin/**` is a client-only app (`+layout.ts`: `ssr = false`). The Google sign-in token lives in
`localStorage['ij-admin-auth']`; real enforcement is the API's admin check. Its code is in `src/lib/admin/`:

- `api.ts` (fetch wrapper with the token, `ApiError`), `auth.svelte.ts`, `toast.svelte.ts`, `lookups.svelte.ts`
  (authors / categories / books shared by pickers and filters).
- `ui/`: Button, Field, Card, Select, Combobox (single / multi / remote search), Tabs, Pagination, SortHeader,
  ConfirmDialog, DragList, … (native-element based, no component library).
- `content/`: **one config-driven engine** for articles, bayan, masail, malfuzat, dua and news. `configs.ts` declares
  columns, filters and the form (tabs → sections → fields); `ContentList`, `ContentForm`, `SideList` and
  `ContentEdit` render any of them. Routes are `admin/[section=content]/…` (the `content` matcher lists the slugs).
- `list/` (`ListPage`, `DataTable`, `SimpleList`, `PagedLoader`: a stale response can never overwrite a newer one),
  `taxonomy/` (authors + categories: list, form, merge, delete-with-usage, reorder), `books/`, `notifications/`,
  `media/` (library with module / author / category / date / unused filters and a "used by" list, picker, upload
  queue with progress), `topics/`, `madrasah/`, `pages/`, `hijri/`, `offline/`, `admins/`.
- `editor/`: the rich-text editor on `@tiptap/core` (no React wrapper), imported lazily so it is only downloaded on
  screens that show an editor.
- The dashboard has its own light/dark preference (`ij-admin-theme`) and sidebar state (`ij-admin-sidebar`).
- Public detail pages show a floating "Edit" button (`components/shared/AdminEditButton.svelte`) to signed-in admins.

## Logs, metrics and browser reports

No third-party service and no visitor id: everything goes to this server's own log and metrics.

- **Request id.** nginx's `X-Request-Id` (one is generated without it) is kept for the whole request
  (`src/lib/server/request-context.ts`), sent on to the API, which logs it as its `TraceId`, and shown as "Reference" on the
  error page. Server log lines are one JSON object each (`src/lib/server/log.ts`): `web.error` (an unhandled error),
  `web.api` (an API call that failed or took over a second), `web.slow` (a response slower than `SLOW_PAGE_MS`, with how
  much of it was API time) and `web.client` (below).
- **`/api/metrics`** (`src/lib/server/metrics.ts`) serves Prometheus text: responses and render time by route, API calls,
  the data cache, event loop lag, memory. It answers 404 to anything that came through nginx.
- **Browsers** (`src/lib/telemetry.ts`, started from `src/hooks.client.ts`) post to `/api/log`: uncaught errors, API calls
  that failed (with the API's request id), and Core Web Vitals for the landing page (TTFB, FCP, LCP, INP, CLS). Errors
  become `web.client` log lines; timings become histograms by route, plus a log line when a page was poor for someone.
  The endpoint caps body size, events per body, field lengths and reports per address.

The dashboards and alerts that read all this are in `../islami-jindegi-rust-api/deploy/monitoring/`.

## Deploy

Pushing does not deploy. Push to `main`, then run `../islami-jindegi-rust-api/deploy/ship web`, which SSHes to the server and runs `~/ij/deploy.sh web`
(source: `../islami-jindegi-rust-api/deploy/build/deploy.sh`). The server fetches the commit, builds the image with podman
from the `Containerfile` (multi-stage, `node:22-alpine`, non-root), restarts the `ij-web` unit, health-checks it and rolls
back to the previous image on failure. From any device with SSH access: `ssh ij '~/ij/deploy.sh web'`. The server runbook is
`../islami-jindegi-rust-api/deploy/SERVER.md`. The image needs only `sharp` and `adhan` in `node_modules` at runtime.
Pass the variables above as container environment; the build args only set defaults.

This app serves **everything** (public, readers and `/{bn,en}/admin/*`); nginx sends all web traffic to it.

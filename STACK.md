# Stack — Locked

| Layer | Choice | Version |
|---|---|---|
| Runtime | Cloudflare Workers | — |
| Backend | Hono | ^4.13 |
| DB | Cloudflare D1 (`jira-db`) | — |
| Frontend | React | ^19.3 |
| Bundler | Vite | ^8.3 |
| Language | TypeScript | ~6.0 |
| Styling | Tailwind v4 (CSS-first, `@theme` tokens) | ^4.3 |
| Icons | Lucide React | ^1.78 |
| Router | React Router | ^7 *(add Phase 0)* |
| Server state | TanStack Query | ^5 *(add Phase 2)* |
| Forms | React Hook Form + Zod | *(add Phase 2)* |
| Tests | Vitest + Testing Library | *(add Phase 0)* |
| Auth | HttpOnly cookie sessions, PBKDF2 via WebCrypto | *(add Phase 1)* |
| Pkg manager | npm | 10.9 |
| Node | 22.23.5 | — |

## Deployment
Single Worker serves static (`dist/`) + API via `@cloudflare/vite-plugin`.

## Known Gaps (address per phase)
- `wrangler.jsonc` has one D1 binding — no `dev`/`prod` split (Phase 0).
- Worker routes hardcode `'tenant_1'` — removed in Phase 1.
- Schema missing: `users`, `contacts`, `activities`, `forms`, `form_submissions`, `recurring_plans`, `audit_log`, `consent_records`, `integrations` (Phase 1a).

## Design Direction
- Anti-AI-look checklist lives in `docs/DESIGN.md` (to be created Phase 0).
- TikTok vertical feed = Home only, scroll-snap, prefetch on card 80% visible.
- Accent color: pending pick (deep teal default).

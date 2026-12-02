# Multi-Tenant SaaS CRM

## Project Overview
A mobile-first, TikTok-style CRM designed for service businesses (Cleaning, Renovation, Interior Design). 

**The Single Source of Truth:** The product vision is defined in `PRD (2).md`. 

## Tech Stack
- **Runtime:** Cloudflare Workers
- **Deployment:** Wrangler CLI
- **Backend API:** Hono
- **Frontend:** React 18+ (Vite) + Tailwind CSS
- **Icons:** Lucide React
- **Database:** Cloudflare D1 (SQLite)

## File Tree
```text
├── .devcontainer/
├── migrations/
│   ├── 0001_create_issues.sql    (Prototype schema)
│   ├── 0002_saas_schema.sql      (Multi-tenant schema)
│   └── 0003_expand_schema.sql    (Jobs, Tasks, Stages, Automations)
├── public/
├── src/
│   ├── assets/
│   ├── worker/
│   │   └── index.ts              (Hono API Backend)
│   ├── App.tsx                   (Main React UI & Client Routing)
│   ├── index.css                 (Tailwind Import)
│   └── main.tsx                  (React Entry Point)
├── .gitignore
├── package.json
├── PRD (2).md
├── PROJECT_RULES.md
├── README.md
├── tsconfig.json
├── vite.config.ts                (Vite + Cloudflare + Tailwind config)
└── wrangler.jsonc                (Cloudflare Worker & D1 binding)
```

## Navigation Routes (UI State)
Since this is a Single Page Application (SPA), routing is handled via React state in `App.tsx`.

**Main Tabs (Bottom Nav):**
- `/` (Home) -> `activeTab === 'home'`: TikTok-style vertical feed of Leads.
- `/pipeline` -> `activeTab === 'pipeline'`: Kanban board of leads by stage.
- `/contacts` -> `activeTab === 'contacts'`: Searchable list of contacts.
- `/jobs` -> `activeTab === 'jobs'`: List of One-time and Recurring jobs.
- `/settings` -> `activeTab === 'settings'`: Menu for Team, Fields, Automations.

**Overlays & Modals:**
- `Lead Drawer`: Opens when clicking a lead. Tabs for Details, Activity, Jobs.
- `Job Drawer`: Opens when clicking a job. Shows task checklist.
- `Create Lead Modal`: Opens via FAB (+) button.
- `Settings Sub-pages`: Replaces Settings view with Team/Fields/Automations.

## Current State
The Frontend UI shell is **visually complete** with realistic mock data. Phase 0 (baseline, guardrails, seed, test harness) is done. Phase 1 (auth + tenant isolation) is complete — worker API is protected by session middleware and all routes are tenant-scoped. Phase 8 (Jobs CRUD routes) is done and curl-verified.

- [x] **Phase 1:** Initialize React + Vite + Hono architecture.
- [x] **Phase 2:** Multi-tenant Database Schema (Tenants, Leads).
- [x] **Phase 3:** Mobile UI Shell (TikTok Feed & Bottom Nav) connected to API.
- [x] **Phase 4:** Global Detail Drawer (Details, Activity, Jobs) with Mock Data.
- [x] **Phase 5:** Detailed Jobs UI (Task Checklists, Progress Bars).
- [x] **Phase 6:** Settings Sub-pages (Team Limits, Custom Fields, Automations).
- [x] **Phase 7:** Expanded D1 Schema (Jobs, Tasks, Pipeline Stages, Automations).
- [x] **Phase 1b:** Auth middleware, auth routes (register/login/logout/me), tenant-scoped API, worker tests.
- [x] **Phase 8:** Jobs CRUD API (POST/PATCH/DELETE /api/jobs + task PATCH). Tenant-scoped, curl-verified.

## Phase 0 — Baseline & Guardrails ✅ (completed)
- [x] **0.1** Vitest + Testing Library installed (`npm run test:run`)
- [x] **0.2** `vitest.config.ts`, smoke test, `src/lib/cn.ts` (build + tests green)
- [x] **0.3** `wrangler.jsonc` env split (dev / production). **Prod D1 `database_id` still `REPLACE_ME`** — see TODO.
- [x] **0.4** `.dev.vars` gitignored + `.dev.vars.example` added
- [x] **0.5** `scripts/seed.sql` — idempotent 2-tenant seed (tenant_1: 3 leads / 1 job, tenant_2: 3 leads / 2 jobs)
- [x] **0.6** `STACK.md` committed (locked stack + known gaps)

## Upcoming
- [x] **Phase 9:** `App.tsx` write actions wired to Jobs CRUD (create/update/delete/task-toggle). Auth gate added — unauth `/api/jobs` no longer crashes `.map`. Verified in browser.
- [x] **Phase 9b:** Login/Logout UI. Auth gate via /api/auth/me, login form on 401, Sign Out wired to /api/auth/logout.
- [x] **Phase 2 (Leads):** Leads CRUD API (POST/PATCH/DELETE /api/leads). Home feed, Pipeline Kanban, New Lead modal, Lead status dropdown, and Delete Lead all wired to real D1. mockLeads removed. Verified end-to-end in browser.
- [x] **Phase 10 (Polish):** Delete Job button, empty states (Home/Contacts/Jobs), loading spinner, error toasts on all 6 write actions, `Every null null` display fix for Recurring jobs.
- [x] **Phase 11 (Recurrence):** Completing a Recurring job auto-spawns the next occurrence (same title/client/cadence, tasks reset to incomplete, status Pending). Returns `spawnedJobId`; UI toasts and refetches. One-time jobs unaffected.
- [x] **Phase 12 (Activities + Filter):** `/api/activities` GET (tenant+subject scoped) and POST (with `user_id`). Lead drawer Activity tab wired — load on tab open, Add Note modal, timeline with user name + timestamp. Jobs tab `All Jobs / Recurring` toggle now filters.
- [x] **Phase 13 (Job Activities):** Job drawer now has Details / Activity tabs. Activity reuses `/api/activities` with `subject_type=job`. `loadActivities` generalized to `(subjectType, subjectId)`. Tab resets on job change.
- [x] **Phase 14 (Contacts):** `contacts` table wired (GET/POST/PATCH/DELETE `/api/contacts`). Contacts tab now reads contacts (not leads). New Contact modal POSTs. Contact detail drawer with Details + Activity tabs (reuses `/api/activities`, `subject_type=contact`). Delete Contact wired.
- [x] **Phase 15 (Lead→Contact Link):** Migration 0005 adds nullable `leads.contact_id`. POST/PATCH validate `contact_id` in tenant. New Lead modal has optional contact picker. Lead drawer shows linked contact card (View) or "Create contact from this lead" button (converts free-text name → contacts row → PATCHes lead). Legacy leads unaffected.
- [x] **Phase 16 (Lead Inline Edit):** Lead drawer fields Company, Contact Name, Location, Deal Value, Description are inline-editable (blur-to-save, optimistic + rollback via `patchLeadField`). Removed fabricated phone/email placeholder rows.
- [x] **Phase 17 (Pipeline Stages → DB):** `pipeline_stages` is source of truth. GET/POST/DELETE `/api/pipeline-stages` (rename deferred). Settings→Pipeline uses real `stageRows` with ids. Delete guard: blocks if last stage or if any lead uses the stage (`409` + count). `loadStages()` populates both `stages` (names, for Pipeline/forms/drawer) and `stageRows` (with ids, for Settings).
- [x] **Phase 18 (Stage Rename):** `PATCH /api/pipeline-stages/:id` with coordinated rename — `leads.status` stores stage name, so `DB.batch()` updates both `leads.status` and `pipeline_stages.name` atomically. Duplicate/empty blocked. Settings→Pipeline stage names are inline-editable (blur saves, `loadStages()` + `loadLeads()` after).
- [x] **Phase 19 (Forms API):** Migration 0006 adds `forms` + `form_submissions` tables. Worker routes: `GET/POST/PATCH/DELETE /api/forms`, `POST /api/forms/:id/submit` (validates required fields against schema, auto-creates lead when `company`+`contact` present), `GET /api/forms/:id/submissions`. Field schema: `{name,label,type,required?,options?}` with types `text|textarea|number|select`. Duplicate names + empty selects rejected.
- [x] **Phase 20 (Forms Builder UI):** Settings→Client Forms reads `/api/forms`. **+ New Form** opens builder modal with field repeater (name/label/type/required/options, add/remove rows). Client pre-filters empty rows; server validates dup names + empty selects and errors surface via toast. `loadForms()` on login.
- [x] **Phase 21 (Dynamic Fill Form):** Fill modal renders fields dynamically from `form.fields` (text/textarea/number/select). `selectedForm` state changed to `Form | null`. Submission POSTs to `/api/forms/:id/submit` with `submissionBusy` guard. Toast distinguishes `Submitted · lead #N created` (auto-lead path, then `loadLeads()`) vs plain `Submitted`.
- [x] **Phase 22 (Submissions Viewer):** Each form row has **Subs** button opening a read-only viewer (`GET /api/forms/:id/submissions`). Renders submissions newest-first with timestamp, submitter, optional `Lead #N` badge, and field label:value pairs derived from `form.fields`. Empty state when no subs.
- [x] **Phase 23 (Team Members Read):** `GET /api/users` returns tenant users (id/email/name/role/status only — never password_hash). Settings→Team reads real data, marks current user "(You)", shows role + status + email. Invite button toasts "coming in a future phase" (real invite flow deferred).
- [x] **Phase 24 (Custom Fields CRUD):** `GET/POST/PATCH/DELETE /api/custom-fields` with type whitelist (Text/Number/Dropdown/Date/Checkbox), duplicate-name guard, tenant-scoped. Settings→Fields reads DB, add/edit modal, inline remove.
- [x] **Phase 25 (Automations Persistence):** `GET /api/automations` + `PATCH /api/automations/:id` (toggle `active`, optional `name`). Settings→Automations reads DB, toggle persists via optimistic update + rollback, header shows active count.
- [x] **Phase 26 (Custom Fields Values API):** Migration 0007 adds `leads.custom_fields TEXT` (JSON) and `custom_fields.options TEXT` (JSON array). `validateLeadCustomFields()` enforces: key exists in tenant definitions, type matches (Text/Number/Dropdown/Date/Checkbox), Dropdown value ∈ options. `/api/leads` POST/PATCH accept `custom_fields`; GET returns parsed object. `/api/custom-fields` accepts `options` (Dropdown only).
- [x] **Phase 27 (Roles + Free plan limits):** Role-based access control — `requireRole(['owner','admin'])` middleware on settings write routes (custom-fields POST/PATCH/DELETE, automations PATCH, pipeline-stages POST/PATCH/DELETE). Staff can read everything but cannot modify settings. Free plan limit: max 5 custom fields per tenant (403 on 6th). UI: role badges on header + team list, "+ Invite"/"+ Add Field"/"Remove stage" gated by role, "at limit" message at 5 fields.
- [ ] **Privacy export, tenant deletion, audit log** (PRD F-17, §12): data export CSV, `DELETE` confirmation, consent checkbox, audit log write routes.
- [ ] **Cron Trigger for recurring jobs** (PRD §9): Cloudflare Cron Trigger calling Hono API to spawn next occurrences.
- [ ] **Tenant onboarding + business-type selection** (PRD F-02, §5): register flow picks business type + template, replaces hardcoded `tenant_1`.
- [ ] **Google OAuth login** (PRD §11): alongside existing email/password.
- [ ] **Staff user seeded for E2E role testing:** `staff1@example.test` / `demo1234` (staff, tenant_1) added to `scripts/seed-users.sql` — log in as staff to verify disabled settings buttons + 403 toasts against real D1.
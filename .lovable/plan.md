
# Slack Bid Review System — Build Plan

A full implementation of the SOW: Supabase database, Slack bot backend (slash command, interactivity, weekly cron), and a Lovable admin dashboard.

## 1. Backend (Lovable Cloud / Supabase)

Enable Lovable Cloud and create the schema from the SOW:

- `users` (Slack members)
- `jobs` (submitted Upwork jobs)
- `votes` (Agree/Disagree, with upsert on `(job_id, voter_user_id)`)
- `duplicate_attempts`
- `weekly_reports`
- `settings` (key/value JSONB; seeded with defaults)
- `user_roles` + `app_role` enum + `has_role()` SECURITY DEFINER (admin gating)

RLS:
- All tables: authenticated admins can read via `has_role(auth.uid(),'admin')`.
- Service role (used by Slack webhooks) bypasses RLS for writes.

## 2. Slack Bot Backend (TanStack server routes)

Public HTTP endpoints under `src/routes/api/public/`:

- `POST /api/public/slack/commands/bid` — verifies Slack signature, opens job submission modal via `views.open`.
- `POST /api/public/slack/interactions` — handles modal submit, Agree/Disagree button clicks, review modal submit.
- `POST /api/public/cron/weekly-report` — protected by `CRON_SECRET` bearer; generates and posts weekly report.
- `GET /api/public/health` — health check.

Logic:
- Slack signing-secret HMAC verification (timing-safe).
- URL normalization (lowercase host, strip query, strip trailing slash) → `normalized_job_key`.
- Duplicate window check using `settings.duplicate_window_days`.
- On valid: insert job, post message to configured channel with Agree/Disagree buttons, store `slack_message_ts`.
- On duplicate: ephemeral response + log `duplicate_attempts`.
- Vote modal → upsert on `(job_id, voter_user_id)`.
- Weekly report aggregates posts/votes/duplicates for previous Mon–Sun in America/New_York.

Required secrets (will prompt user): `SLACK_SIGNING_SECRET`, `SLACK_BOT_TOKEN`, `SLACK_BID_CHANNEL_ID`, `CRON_SECRET`.

## 3. Admin Dashboard (Frontend)

Auth: email/password via Supabase. First signed-up user can be promoted to admin via SQL (documented). Non-admins see "Access denied".

Routes (under `_authenticated/`):
- `/` (public landing → redirects to `/auth` or `/dashboard`)
- `/auth` — login/signup
- `/_authenticated/dashboard` — overview stats (jobs posted, agree/disagree/no-selection, top posters/reviewers, avg rates, recent jobs)
- `/_authenticated/jobs` — searchable/filterable table
- `/_authenticated/jobs/$id` — detail with vote breakdown and reviewer notes
- `/_authenticated/members` — per-member stats
- `/_authenticated/duplicates` — duplicate attempts list
- `/_authenticated/reports` — weekly report history, view/copy text
- `/_authenticated/settings` — edit settings (duplicate window, report day/time, timezone, note requirements, channel ID)

## 4. Design

Dark, focused operations console aesthetic — slate/zinc background, electric-blue accent, mono numerals for stats. Clean tables, sidebar nav, sticky filters. Not generic shadcn purple.

## 5. Out of scope (per SOW §12)

No Upwork scraping, AI scoring, proposals, payments, multi-workspace.

## Technical notes

- Slack interactions are `application/x-www-form-urlencoded` with a `payload` JSON field — parse accordingly.
- All Slack endpoints use `supabaseAdmin` loaded inside the handler (server-only).
- Weekly cron expected to be triggered by an external scheduler (Render/Railway/GitHub Actions/EventBridge) hitting `/api/public/cron/weekly-report` with `Authorization: Bearer $CRON_SECRET`. Setup is documented in a `SLACK_SETUP.md`.
- After build, you'll need to: create the Slack app, paste secrets, point the slash command + interactivity URLs to your published Lovable URL, and configure an external cron.

## Confirm before I start

1. OK to scope the dashboard auth to email/password (with a documented SQL snippet to promote yourself to admin), rather than wiring Slack OAuth for dashboard login?
2. OK that the weekly cron requires an external scheduler call (no built-in scheduler on Lovable Cloud workers)?

If yes to both, I'll start building immediately after your approval.

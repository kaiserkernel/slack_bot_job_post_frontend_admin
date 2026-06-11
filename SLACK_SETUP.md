# Slack Bid Review — Setup

This project ships:
- **Admin dashboard** (sign in at `/auth`). The first user to sign up becomes admin automatically.
- **Slack bot HTTP endpoints** under `/api/public/slack/*` and a weekly cron endpoint at `/api/public/cron/weekly-report`.

## 1. Create the Slack app

1. Go to https://api.slack.com/apps → **Create New App** → **From scratch**.
2. **OAuth & Permissions** → add Bot Token Scopes:
   - `commands`
   - `chat:write`
   - `chat:write.public`
   - `users:read`
   - `users:read.email` (optional)
3. **Slash Commands** → **Create New Command**
   - Command: `/bid`
   - Request URL: `https://<your-published-url>/api/public/slack/commands/bid`
4. **Interactivity & Shortcuts** → enable, set Request URL:
   - `https://<your-published-url>/api/public/slack/interactions`
5. **Install to Workspace**, copy:
   - **Signing Secret** → `SLACK_SIGNING_SECRET`
   - **Bot User OAuth Token** → `SLACK_BOT_TOKEN`
6. Invite the bot to the private review channel and copy the channel ID
   (`C0123…`) → `SLACK_BID_CHANNEL_ID` (or set it in the dashboard's Settings page).

Add these via **Project → Secrets**.

## 2. First admin login

1. Visit `/auth` and create an account. The first account is granted the
   `admin` role automatically.
2. Open the dashboard at `/dashboard`.

To promote additional admins later, ask an existing admin or run (in the SQL
console):

```sql
insert into public.user_roles (user_id, role)
values ('<auth_user_id>', 'admin');
```

## 3. Weekly cron

The route `/api/public/cron/weekly-report` generates and posts the weekly
report. Trigger it every Monday at 6 AM America/New_York from any scheduler
(Render Cron, Railway Cron, GitHub Actions, AWS EventBridge, or Supabase
`pg_cron` + `pg_net`).

To require an auth token, set the optional `CRON_SECRET` secret and send
`Authorization: Bearer $CRON_SECRET`.

Example GitHub Actions:

```yaml
on:
  schedule: [{ cron: "0 10 * * 1" }] # 10:00 UTC ≈ 06:00 EDT
jobs:
  call:
    runs-on: ubuntu-latest
    steps:
      - run: |
          curl -X POST https://<your-published-url>/api/public/cron/weekly-report \
            -H "Authorization: Bearer ${{ secrets.CRON_SECRET }}"
```

## 4. Health check

`GET /api/public/health` returns `{ ok: true }`.

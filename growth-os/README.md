# DIDI GROWTH OS

A private operations assistant for a freelance media buyer. It keeps clients, objectives, campaigns, performance logs, tasks, decisions, communications and reports in one place, and includes a Claude assistant that works only from what you have recorded.

**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · shadcn-style components on Radix UI · Supabase (Postgres, Auth, Storage, RLS) · Anthropic Claude API · Recharts · Lucide · Vercel.

---

## What it does

| Section | What you can do |
|---|---|
| **Overview** | Live stats (active clients, running campaigns, clients needing attention, outstanding/overdue tasks, follow-ups, deadlines), a daily AI briefing generated from your data, and a rule-based action list ordered by urgency. |
| **Clients** | Create, edit, archive and delete clients (delete requires typing the client's name). Search and filter. Each client has 8 tabs: Overview, Objectives, Campaigns, Performance history, Tasks, Strategy & decisions, Communications and Reports. |
| **Campaigns** | Meta, TikTok and other platforms. Statuses are Draft, Active, Paused, Completed and Under review. Each campaign page has period comparisons, creative-vs-creative and campaign-vs-campaign comparisons, its log history, journal, recommendations and tasks. |
| **Performance updates** | Enter the 18 metrics by hand, or upload an Ads Manager screenshot. Claude extracts the values and you check and confirm them before anything is saved. Each value is labelled as platform-reported, manually entered, screenshot-extracted or calculated. Ratios such as CTR, CPC, CPM, CPL, CPA, ROAS and conversion rate are recalculated from summed inputs and never averaged. |
| **AI Assistant** | A chat with read access to your records through tools (portfolio, client dossier, performance, period comparison, history search, tasks). Its recommendations are structured: problem, evidence, likely cause, action, reason, expected outcome, metric to monitor and review timeframe. **Every write is a proposal that you approve or reject.** |
| **Tasks & Follow-ups** | Tasks with priorities, due dates and links to clients and campaigns, plus views for today, overdue and upcoming work. AI-proposed tasks wait for your approval, and client and communication follow-ups appear here too. |
| **Performance Analytics** | Portfolio table, per-client trend charts, and day, week, month or custom comparisons. Spend is never added up across different currencies. |
| **Reports** | Weekly, monthly or custom reports. The key-metrics table is generated in code from your logs, and the AI drafts the narrative only from recorded work. All sections can be edited, and **Export PDF** opens a print layout ready for "Save as PDF". |
| **Settings** | Account details, AI configuration status and a full JSON export of your data. |

### AI guardrails

- The Anthropic API key is used **only on the server** (the Claude client, prompts, tools and context builders import `server-only`).
- The model cannot change records directly. Its write tools create rows in `ai_proposals`, and a change is applied only when you click **Approve**, after the payload is validated again.
- It has no connection to the ad platforms. It never pauses, edits or changes live campaigns, and it does not recommend raising budgets without evidence.
- The prompts tell it not to invent metrics, results or completed actions, and to say when data is missing. Report numbers come from code, not from the model.

---

## Setup

### 1. Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Run the schema. Either open **SQL Editor**, paste `supabase/migrations/20261207000001_init.sql` and run it, or use the CLI with `supabase link` and then `supabase db push`.
   This creates all tables, row-level security (owner-only, forced), triggers and a private `screenshots` storage bucket with per-user folder policies.
3. Go to **Authentication → Sign In / Providers**, keep Email enabled and **turn off "Allow new users to sign up"**.
4. Go to **Authentication → Users → Add user**, create your own account with a password and tick "Auto confirm".
5. Go to **Authentication → URL Configuration**, set the Site URL to your deployed URL and add `https://<your-domain>/auth/callback` (plus `http://localhost:3000/auth/callback`) to the Redirect URLs. This is only needed for magic-link sign-in.

### 2. Environment variables

Copy `.env.example` to `.env.local` and fill it in:

| Variable | Where | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API | Public |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Same page (anon / publishable key) | Public. RLS protects all data. |
| `GEMINI_API_KEY` | aistudio.google.com/apikey (free tier) | **Server only.** Used when no Anthropic key is set. On the free tier Google may use prompts to improve its products. |
| `ANTHROPIC_API_KEY` | console.anthropic.com (paid) | **Server only.** Never prefix it with `NEXT_PUBLIC_`. Takes priority over Gemini when set. |
| `AI_PROVIDER` | optional, `anthropic` or `gemini` | Forces one provider when both keys are set. |
| `GEMINI_MODEL` | optional | Defaults to `gemini-3.8-flash`. |
| `ALLOWED_EMAILS` | Your email(s), comma-separated | Anyone else is refused, even with a valid Supabase session. |
| `ANTHROPIC_MODEL` | optional | Defaults to `claude-opus-5-5`. |
| `APP_TIMEZONE` | optional, e.g. `Europe/London` | Sets what counts as "today", overdue tasks and the daily briefing. |

The Supabase **service-role key is not used anywhere** and should not be added.

### 3. Run locally

```bash
cd growth-os
npm install
npm run dev        # http://localhost:3000
```

### 4. Deploy to Vercel

1. Import the repository in Vercel and set **Root Directory** to `growth-os`.
2. Add the environment variables above under Project → Settings → Environment Variables.
3. Deploy, then add the production `/auth/callback` URL in Supabase (step 1.5).

Screenshots are resized in the browser and uploaded straight to private Supabase Storage, so they stay under Vercel's request-size limit.

---

## Testing

```bash
npm test            # unit tests (vitest): metrics engine, objectives, alerts, reports, env/allow-list
npm run typecheck   # tsc --noEmit
npm run lint
npm run build
```

**Database security test.** `supabase/tests/rls_test.sql` checks cross-user isolation, attempts to spoof `user_id`, cross-user foreign keys, the campaign/client consistency trigger, that journal history is kept when a campaign is deleted, and that anonymous access is denied. Run it against a local Supabase database (`supabase start`, then `psql "$DB_URL" -f supabase/tests/rls_test.sql`). It prints `ALL RLS TESTS PASSED`.

---

## Project structure

```
growth-os/
├── supabase/migrations/        # schema, RLS, triggers, storage policies
├── supabase/tests/             # SQL RLS tests
├── src/proxy.ts                # auth gate (Next 16 "proxy", formerly middleware)
├── src/app/(app)/              # authenticated pages
├── src/app/api/                # chat (streaming), screenshot, briefing, reports/generate, export
├── src/app/print/reports/[id]  # print / PDF layout
├── src/lib/actions/            # server actions (validated with zod, scoped to the user)
├── src/lib/ai/                 # Claude client, prompts, tools, context builders (server-only)
├── src/lib/metrics.ts          # metric derivation, aggregation, comparisons
├── src/lib/objectives.ts       # objective pacing → On track / At risk / Behind / Achieved
├── src/lib/insights.ts         # rule-based alerts for the action list
├── src/components/             # UI
└── tests/                      # vitest unit tests
```

## Data model

`clients`, `client_objectives`, `campaigns`, `performance_logs`, `tasks`, `optimization_decisions` (the campaign journal), `ai_recommendations`, `client_communications`, `reports`, `chat_conversations`, `chat_messages`, `ai_proposals` (pending AI writes) and `daily_briefings`. Every table has a `user_id` and owner-only RLS policies. Foreign keys are composite `(id, user_id)`, so one user's rows can never reference another user's rows.

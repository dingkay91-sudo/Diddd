-- DIDI GROWTH OS — initial schema
-- Every row is owned by an auth user (user_id) and protected by Row Level Security.
-- Child tables use composite foreign keys (id, user_id) so a row can never point
-- at another user's client or campaign.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- clients
-- ---------------------------------------------------------------------------
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_name text not null check (length(trim(client_name)) > 0),
  business_name text,
  industry text,
  contact_name text,
  contact_email text,
  contact_phone text,
  website text,
  social_accounts text,
  product_service text,
  product_price numeric(14,2),
  offer_description text,
  target_audience text,
  target_location text,
  ad_platforms text[] not null default '{}',
  monthly_fee numeric(14,2),
  ad_budget numeric(14,2),
  currency text not null default 'USD',
  contract_start date,
  contract_end date,
  service_duration text,
  status text not null default 'active'
    check (status in ('prospect','onboarding','active','paused','completed','churned')),
  primary_objective text,
  secondary_objectives text,
  target_kpis text,
  current_challenges text,
  client_expectations text,
  notes text,
  next_follow_up date,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index clients_user_idx on public.clients(user_id, archived_at);
create trigger clients_updated before update on public.clients
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- client_objectives
-- ---------------------------------------------------------------------------
create table public.client_objectives (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null,
  title text not null,
  metric text not null
    check (metric in ('leads','purchases','revenue','cpa','cost_per_lead','roas','ctr','conversion_rate','custom')),
  -- cumulative: total over the period should reach target (e.g. 100 leads)
  -- at_most:    value should stay at or below target (e.g. CPA <= 20)
  -- at_least:   value should stay at or above target (e.g. ROAS >= 3)
  target_type text not null default 'cumulative'
    check (target_type in ('cumulative','at_most','at_least')),
  target_value numeric(14,4) not null,
  period_start date,
  period_end date,
  -- 'ad_metrics' = computed from performance logs; 'manual' = business result you record
  actual_source text not null default 'ad_metrics' check (actual_source in ('ad_metrics','manual')),
  manual_actual numeric(14,4),
  manual_actual_updated_at timestamptz,
  is_primary boolean not null default false,
  notes text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade
);
create index client_objectives_client_idx on public.client_objectives(client_id);
create trigger client_objectives_updated before update on public.client_objectives
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- campaigns
-- ---------------------------------------------------------------------------
create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null,
  name text not null check (length(trim(name)) > 0),
  platform text not null check (platform in ('meta','tiktok','google','snapchat','linkedin','other')),
  platform_other text,
  objective text,
  status text not null default 'draft'
    check (status in ('draft','active','paused','completed','under_review')),
  start_date date,
  end_date date,
  daily_budget numeric(14,2),
  total_budget numeric(14,2),
  target_audience text,
  creative_type text,
  offer text,
  landing_page text,
  strategy text,
  optimization_goal text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade
);
create index campaigns_client_idx on public.campaigns(client_id);
create index campaigns_user_status_idx on public.campaigns(user_id, status);
create trigger campaigns_updated before update on public.campaigns
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- performance_logs
-- Only values you entered (or confirmed from a screenshot) are stored.
-- Derived metrics left null here are calculated in the app when inputs exist,
-- and shown as "calculated" — never stored as if reported.
-- ---------------------------------------------------------------------------
create table public.performance_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null,
  campaign_id uuid not null,
  period_start date not null,
  period_end date not null,
  creative_label text,
  data_source text not null default 'manual'
    check (data_source in ('platform_reported','manual','screenshot_extracted')),
  spend numeric(14,2),
  impressions bigint,
  reach bigint,
  frequency numeric(10,4),
  cpm numeric(14,4),
  link_clicks bigint,
  ctr numeric(10,4),          -- percent, e.g. 1.25 = 1.25%
  cpc numeric(14,4),
  landing_page_views bigint,
  leads bigint,
  cost_per_lead numeric(14,4),
  add_to_carts bigint,
  initiate_checkouts bigint,
  purchases bigint,
  revenue numeric(14,2),
  cpa numeric(14,4),
  roas numeric(10,4),
  conversion_rate numeric(10,4), -- percent
  screenshot_path text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end >= period_start),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade,
  foreign key (campaign_id, user_id) references public.campaigns(id, user_id) on delete cascade
);
create index performance_logs_campaign_idx on public.performance_logs(campaign_id, period_start desc);
create index performance_logs_client_idx on public.performance_logs(client_id, period_start desc);
create trigger performance_logs_updated before update on public.performance_logs
  for each row execute function public.set_updated_at();

-- performance log must belong to the campaign's client
create or replace function public.check_log_campaign_client()
returns trigger language plpgsql as $$
begin
  if not exists (select 1 from public.campaigns c where c.id = new.campaign_id and c.client_id = new.client_id) then
    raise exception 'campaign does not belong to client';
  end if;
  return new;
end $$;
create trigger performance_logs_client_check before insert or update on public.performance_logs
  for each row execute function public.check_log_campaign_client();

-- ---------------------------------------------------------------------------
-- ai_recommendations
-- ---------------------------------------------------------------------------
create table public.ai_recommendations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null,
  campaign_id uuid,
  problem text not null,
  evidence text,
  likely_cause text,
  recommended_action text not null,
  rationale text,
  expected_outcome text,
  metric_to_monitor text,
  review_timeframe text,
  priority text not null default 'medium' check (priority in ('low','medium','high','critical')),
  status text not null default 'proposed'
    check (status in ('proposed','accepted','implemented','rejected','dismissed')),
  implemented_at timestamptz,
  outcome_notes text,
  conversation_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade,
  foreign key (campaign_id, user_id) references public.campaigns(id, user_id) on delete set null (campaign_id)
);
create index ai_recommendations_client_idx on public.ai_recommendations(client_id, status);
create trigger ai_recommendations_updated before update on public.ai_recommendations
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- optimization_decisions (campaign journal)
-- ---------------------------------------------------------------------------
create table public.optimization_decisions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null,
  campaign_id uuid,
  decision_date date not null default current_date,
  change_type text not null default 'other'
    check (change_type in ('budget','audience','creative','offer','landing_page','bidding','structure','tracking','pause','launch','test','other')),
  is_test boolean not null default false,
  what_changed text not null,
  why_changed text,
  previous_performance text,
  expected_result text,
  actual_result text,
  lessons_learned text,
  outcome text not null default 'pending'
    check (outcome in ('pending','positive','negative','neutral','inconclusive')),
  review_date date,
  recommendation_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade,
  foreign key (campaign_id, user_id) references public.campaigns(id, user_id) on delete set null (campaign_id),
  foreign key (recommendation_id, user_id) references public.ai_recommendations(id, user_id) on delete set null (recommendation_id)
);
create index optimization_decisions_client_idx on public.optimization_decisions(client_id, decision_date desc);
create index optimization_decisions_campaign_idx on public.optimization_decisions(campaign_id);
create trigger optimization_decisions_updated before update on public.optimization_decisions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- tasks
-- ---------------------------------------------------------------------------
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  campaign_id uuid,
  title text not null check (length(trim(title)) > 0),
  description text,
  priority text not null default 'medium' check (priority in ('low','medium','high','urgent')),
  due_date date,
  status text not null default 'pending' check (status in ('pending','in_progress','completed','blocked')),
  category text not null default 'other'
    check (category in ('optimization','reporting','follow_up','creative','setup','client_request','analysis','admin','other')),
  source text not null default 'manual' check (source in ('manual','ai')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade,
  foreign key (campaign_id, user_id) references public.campaigns(id, user_id) on delete set null (campaign_id)
);
create index tasks_user_status_idx on public.tasks(user_id, status, due_date);
create index tasks_client_idx on public.tasks(client_id);
create trigger tasks_updated before update on public.tasks
  for each row execute function public.set_updated_at();

create or replace function public.set_task_completed_at()
returns trigger language plpgsql as $$
begin
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status is distinct from 'completed') then
    new.completed_at = coalesce(new.completed_at, now());
  elsif new.status <> 'completed' then
    new.completed_at = null;
  end if;
  return new;
end $$;
create trigger tasks_completed before insert or update on public.tasks
  for each row execute function public.set_task_completed_at();

-- ---------------------------------------------------------------------------
-- client_communications
-- ---------------------------------------------------------------------------
create table public.client_communications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null,
  comm_date date not null default current_date,
  channel text not null default 'other'
    check (channel in ('email','whatsapp','call','meeting','slack','sms','other')),
  direction text not null default 'inbound' check (direction in ('inbound','outbound')),
  comm_type text not null default 'update'
    check (comm_type in ('update','feedback','request','approval','complaint','objective_change','other')),
  summary text not null,
  follow_up_required boolean not null default false,
  follow_up_date date,
  follow_up_done boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade
);
create index client_communications_client_idx on public.client_communications(client_id, comm_date desc);
create index client_communications_followup_idx on public.client_communications(user_id, follow_up_required, follow_up_done);
create trigger client_communications_updated before update on public.client_communications
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- reports
-- ---------------------------------------------------------------------------
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null,
  report_type text not null default 'weekly' check (report_type in ('weekly','monthly','custom')),
  period_start date not null,
  period_end date not null,
  title text not null,
  -- { objective, work_completed, campaign_performance, key_metrics, tests_conducted,
  --   findings, challenges, optimization_actions, next_plan }
  sections jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft','final')),
  generated_by_ai boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end >= period_start),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade
);
create index reports_client_idx on public.reports(client_id, period_end desc);
create trigger reports_updated before update on public.reports
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- chat_conversations / chat_messages
-- ---------------------------------------------------------------------------
create table public.chat_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  title text not null default 'New conversation',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete set null (client_id)
);
create index chat_conversations_user_idx on public.chat_conversations(user_id, updated_at desc);
create trigger chat_conversations_updated before update on public.chat_conversations
  for each row execute function public.set_updated_at();

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  conversation_id uuid not null,
  role text not null check (role in ('user','assistant')),
  content text not null default '',
  tool_activity jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  foreign key (conversation_id, user_id) references public.chat_conversations(id, user_id) on delete cascade
);
create index chat_messages_conversation_idx on public.chat_messages(conversation_id, created_at);

-- ---------------------------------------------------------------------------
-- ai_proposals — anything the assistant wants to write waits here for approval
-- ---------------------------------------------------------------------------
create table public.ai_proposals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  conversation_id uuid,
  kind text not null check (kind in ('create_task','journal_entry','journal_result','recommendation','update_client','create_objective','log_communication','update_recommendation_status')),
  summary text not null,
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected','failed')),
  result_id uuid,
  error text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  foreign key (conversation_id, user_id) references public.chat_conversations(id, user_id) on delete cascade
);
create index ai_proposals_user_status_idx on public.ai_proposals(user_id, status);
create index ai_proposals_conversation_idx on public.ai_proposals(conversation_id);

-- ---------------------------------------------------------------------------
-- daily_briefings — cached AI briefing per day
-- ---------------------------------------------------------------------------
create table public.daily_briefings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  briefing_date date not null,
  content jsonb not null,
  created_at timestamptz not null default now(),
  unique (user_id, briefing_date)
);

-- ---------------------------------------------------------------------------
-- Row Level Security: owner-only access on every table
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'clients','client_objectives','campaigns','performance_logs','ai_recommendations',
    'optimization_decisions','tasks','client_communications','reports',
    'chat_conversations','chat_messages','ai_proposals','daily_briefings'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format($p$create policy "owner_select" on public.%I for select to authenticated using (user_id = (select auth.uid()))$p$, t);
    execute format($p$create policy "owner_insert" on public.%I for insert to authenticated with check (user_id = (select auth.uid()))$p$, t);
    execute format($p$create policy "owner_update" on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))$p$, t);
    execute format($p$create policy "owner_delete" on public.%I for delete to authenticated using (user_id = (select auth.uid()))$p$, t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Storage: private bucket for campaign screenshots, one folder per user
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('screenshots', 'screenshots', false, 10485760, array['image/png','image/jpeg','image/webp','image/gif'])
on conflict (id) do nothing;

create policy "screenshots_owner_read" on storage.objects for select to authenticated
  using (bucket_id = 'screenshots' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "screenshots_owner_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'screenshots' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "screenshots_owner_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'screenshots' and (storage.foldername(name))[1] = (select auth.uid())::text);

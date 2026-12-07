-- RLS & integrity checks. Run against a database with the migration applied
-- (see README "Testing"). Raises an exception on the first failure.
begin;
insert into auth.users(id) values
  ('11111111-1111-1111-1111-111111111111'),
  ('22222222-2222-2222-2222-222222222222');

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

insert into public.clients(id, client_name) values ('aaaaaaaa-0000-0000-0000-000000000001', 'User1 Client');
insert into public.campaigns(id, client_id, name, platform) values
  ('cccccccc-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Camp', 'meta');
insert into public.performance_logs(client_id, campaign_id, period_start, period_end, spend, purchases)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', '2026-12-01', '2026-12-01', 100, 2);
insert into public.tasks(client_id, title, status) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Done task', 'completed');

do $$ begin
  if (select completed_at from public.tasks where title = 'Done task') is null then
    raise exception 'FAIL: completed_at trigger';
  end if;
end $$;

-- switch to user 2
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
do $$ begin
  if (select count(*) from public.clients) <> 0 then raise exception 'FAIL: user2 can see user1 clients'; end if;
  if (select count(*) from public.performance_logs) <> 0 then raise exception 'FAIL: user2 can see user1 logs'; end if;
  update public.clients set client_name = 'hacked';
  if found then raise exception 'FAIL: user2 updated user1 client'; end if;
end $$;

-- user2 cannot attach a task to user1's client (composite FK)
do $$ begin
  begin
    insert into public.tasks(client_id, title) values ('aaaaaaaa-0000-0000-0000-000000000001', 'sneaky');
    raise exception 'FAIL: cross-user FK insert allowed';
  exception when foreign_key_violation then null;
  end;
end $$;

-- user2 cannot spoof user_id
do $$ begin
  begin
    insert into public.clients(user_id, client_name) values ('11111111-1111-1111-1111-111111111111', 'spoof');
    raise exception 'FAIL: spoofed user_id allowed';
  exception when insufficient_privilege then null;
  end;
end $$;

-- log/campaign client mismatch rejected
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
insert into public.clients(id, client_name) values ('aaaaaaaa-0000-0000-0000-000000000002', 'Other client');
do $$ begin
  begin
    insert into public.performance_logs(client_id, campaign_id, period_start, period_end)
      values ('aaaaaaaa-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000001', '2026-12-01', '2026-12-01');
    raise exception 'FAIL: mismatched campaign/client accepted';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
end $$;

-- deleting a campaign nulls journal campaign_id but keeps the entry
insert into public.optimization_decisions(client_id, campaign_id, what_changed)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', 'Raised budget');
delete from public.campaigns where id = 'cccccccc-0000-0000-0000-000000000001';
do $$ begin
  if (select count(*) from public.optimization_decisions where campaign_id is null) <> 1 then
    raise exception 'FAIL: journal entry not preserved on campaign delete';
  end if;
end $$;

-- anon sees nothing
reset role;
set local role anon;
do $$ begin
  begin
    perform 1 from public.clients;
    raise exception 'FAIL: anon can read clients';
  exception when insufficient_privilege then null;
  end;
end $$;

select 'ALL RLS TESTS PASSED' as result;
rollback;

begin;
alter table public.ai_office_settings
  add column monthly_requests integer not null default 0 check (monthly_requests between 0 and 1000000),
  add column monthly_idr integer not null default 0 check (monthly_idr between 0 and 1000000000),
  add column updated_by text;

create table public.ai_office_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('settings','request')),
  actor text not null,
  provider text not null,
  feature text,
  cost_idr integer not null default 0 check (cost_idr >= 0),
  changes jsonb
);
create index ai_office_time on public.ai_office_events(created_at desc);
alter table public.ai_office_events enable row level security;
revoke all on public.ai_office_events from public, anon, authenticated, service_role;
grant select, insert on public.ai_office_events to service_role;

create function public.ai_office_audit() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  insert into public.ai_office_events(kind,actor,provider,changes)
    values ('settings',coalesce(new.updated_by,'system'),new.provider,
      jsonb_build_object('before',to_jsonb(old),'after',to_jsonb(new)));
  return new;
end;
$$;
create trigger ai_office_audit before update on public.ai_office_settings
  for each row execute function public.ai_office_audit();

create view public.ai_office_month with (security_invoker=true) as
select count(*) as requests, coalesce(sum(cost_idr),0) as cost_idr
from public.ai_office_events
where kind='request' and created_at >= date_trunc('month', now(), 'Asia/Jakarta');
revoke all on public.ai_office_month from public, anon, authenticated;
grant select on public.ai_office_month to service_role;
commit;

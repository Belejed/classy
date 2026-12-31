-- AI Office foundation: disabled by default; server-only access.
begin;
create table if not exists public.ai_office_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  provider text not null default 'dots',
  approval_required boolean not null default true check (approval_required),
  permissions jsonb not null default '{"tasks":false,"schedule":false,"drive":false,"summaries":false,"exam_prep":false,"reports":false}'::jsonb check (jsonb_typeof(permissions) = 'object'),
  updated_at timestamptz not null default now()
);
insert into public.ai_office_settings (id) values (true) on conflict (id) do nothing;
alter table public.ai_office_settings enable row level security;
revoke all on public.ai_office_settings from public, anon, authenticated;
grant select, update on public.ai_office_settings to service_role;
commit;

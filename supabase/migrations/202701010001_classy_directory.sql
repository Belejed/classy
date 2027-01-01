-- Classy V2 on the existing project. Abort the entire transaction on a collision.
begin;
do $$
begin
  if to_regnamespace('classy_v2_private') is not null or exists (
    select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='classy_v2_lookup_nim'
  ) then
    raise exception 'Classy V2 directory already exists. Inspect it before continuing.';
  end if;
end $$;
create schema classy_v2_private;
revoke all on schema classy_v2_private from public, anon, authenticated;

create table classy_v2_private.classes (
  id text primary key,
  name text not null,
  owner_uid text not null,
  semester_count integer not null check (semester_count >= 1),
  active_semester integer not null check (active_semester between 1 and semester_count)
);
create table classy_v2_private.members (
  class_id text not null references classy_v2_private.classes(id),
  firebase_uid text not null,
  nim text,
  role text not null,
  status text not null,
  primary key (class_id, firebase_uid)
);
create index members_by_user on classy_v2_private.members(firebase_uid, class_id);
create index members_by_nim on classy_v2_private.members(nim, firebase_uid)
  where status='approved' and nim is not null;
alter table classy_v2_private.classes enable row level security;
alter table classy_v2_private.members enable row level security;
revoke all on all tables in schema classy_v2_private from public, anon, authenticated, service_role;

-- Only enable this lookup after importing and validating every class.
create function public.classy_v2_lookup_nim(p_nim text) returns text
language sql stable security definer set search_path=''
as $$
  select case when count(distinct firebase_uid)=1 then min(firebase_uid) end
  from classy_v2_private.members
  where status='approved' and nim=p_nim;
$$;
revoke all on function public.classy_v2_lookup_nim(text) from public, anon, authenticated;
grant execute on function public.classy_v2_lookup_nim(text) to service_role;
commit;

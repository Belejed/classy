-- Atomic, server-only publication of a complete Firebase directory.
begin;
alter table classy_v2_private.classes add column snapshot_at timestamptz;
alter table classy_v2_private.members add column snapshot_at timestamptz;
create table classy_v2_private.directory_state (
  singleton boolean primary key default true check (singleton),
  snapshot_at timestamptz not null
);
alter table classy_v2_private.directory_state enable row level security;
revoke all on classy_v2_private.directory_state from public,anon,authenticated,service_role;

create function public.classy_v2_publish_directory(p_rooms jsonb, p_snapshot timestamptz)
returns boolean language plpgsql security definer set search_path=''
as $$
begin
  if p_snapshot is null or p_snapshot < now()-interval '2 minutes' or
     p_snapshot > now()+interval '10 seconds' or p_rooms is null or
     jsonb_typeof(p_rooms)<>'array' or jsonb_array_length(p_rooms)=0 then
    raise exception 'Invalid snapshot';
  end if;
  insert into classy_v2_private.directory_state as d (singleton,snapshot_at)
    values (true,p_snapshot) on conflict(singleton) do update
    set snapshot_at=excluded.snapshot_at where d.snapshot_at<excluded.snapshot_at;
  if not found then return false; end if;

  insert into classy_v2_private.classes (id,name,owner_uid,semester_count,active_semester,snapshot_at)
    select r.id,r.name,r.owner_uid,r.semester_count,r.active_semester,p_snapshot
    from jsonb_to_recordset(p_rooms) as r(id text,name text,owner_uid text,semester_count integer,active_semester integer)
    on conflict(id) do update set name=excluded.name, owner_uid=excluded.owner_uid,
      semester_count=excluded.semester_count,active_semester=excluded.active_semester,snapshot_at=excluded.snapshot_at;

  insert into classy_v2_private.members (class_id,firebase_uid,nim,role,status,snapshot_at)
    select r.id,m.firebase_uid,m.nim,m.role,'approved',p_snapshot
    from jsonb_to_recordset(p_rooms) as r(id text,members jsonb)
    cross join lateral jsonb_to_recordset(r.members) as m(firebase_uid text,nim text,role text)
    on conflict(class_id,firebase_uid) do update set nim=excluded.nim,role=excluded.role,
      status=excluded.status,snapshot_at=excluded.snapshot_at;
  return true;
end $$;

-- Expired or incomplete directories trigger a refresh, never an old mapping.
create function public.classy_v2_find_nim(p_nim text) returns jsonb
language sql stable security definer set search_path=''
as $$
  select jsonb_build_object('fresh',s.snapshot_at is not null,'uid',
    (select case when count(distinct firebase_uid)=1 then min(firebase_uid) end
     from classy_v2_private.members m where m.status='approved'
       and m.nim=p_nim and m.snapshot_at=s.snapshot_at))
  from (select max(snapshot_at) as snapshot_at from classy_v2_private.directory_state
        where snapshot_at > now()-interval '5 minutes') s;
$$;
revoke all on function public.classy_v2_lookup_nim(text) from service_role;
revoke all on function public.classy_v2_find_nim(text) from public,anon,authenticated;
revoke all on function public.classy_v2_publish_directory(jsonb,timestamptz) from public,anon,authenticated;
grant execute on function public.classy_v2_find_nim(text) to service_role;
grant execute on function public.classy_v2_publish_directory(jsonb,timestamptz) to service_role;
commit;

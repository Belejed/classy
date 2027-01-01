-- Run in the existing project's SQL Editor before applying Classy V2.
-- Returns schema metadata only. No member records or credentials.
begin transaction read only;
select
  to_regnamespace('classy_v2_private') is not null as v2_schema_exists,
  exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
         where n.nspname='public' and p.proname='classy_v2_lookup_nim') as v2_lookup_exists;

select c.relname as legacy_table, c.relrowsecurity as rls_enabled,
       has_table_privilege('anon',c.oid,'SELECT') as anon_select_grant,
       has_table_privilege('anon',c.oid,'UPDATE') as anon_update_grant,
       array(select p.policyname from pg_policies p
             where p.schemaname='public' and p.tablename=c.relname
               and p.roles && array['public','anon']::name[]
               and (p.qual='true' or p.with_check='true')) as unrestricted_policies
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind in ('r','p')
  and c.relname in ('workspaces','tasks','schedules','notes','workspace_settings')
order by c.relname;
commit;

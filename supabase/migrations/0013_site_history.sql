-- Landing page editor: every publish is kept as a version (history + restore).
-- Run after 0011_site.sql.

create table if not exists site_content_versions (
  id bigint generated always as identity primary key,
  key text not null,
  version int not null,
  data jsonb not null,
  note text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (key, version)
);
alter table site_content_versions enable row level security;
drop policy if exists admin_read on site_content_versions;
create policy admin_read on site_content_versions for select to authenticated using (is_admin());
-- no write policies: versions are only created through save_site_content()

-- The texts that are live today become version 1
insert into site_content_versions(key, version, data, note, created_by, created_at)
select s.key, 1, s.data, 'Versão inicial', null, s.updated_at
from site_content s
where not exists (select 1 from site_content_versions v where v.key = s.key);

create or replace function save_site_content(p_key text, p_data jsonb, p_note text default null) returns int
language plpgsql security definer set search_path = public as $$
declare v int;
begin
  if not is_admin() then raise exception 'not_allowed'; end if;
  if p_key not in ('landing') then raise exception 'unknown_key'; end if;
  if jsonb_typeof(p_data) <> 'object' or coalesce(trim(p_data ->> 'brand'), '') = '' then raise exception 'invalid_content'; end if;
  if pg_column_size(p_data) > 100000 then raise exception 'too_large'; end if;
  perform pg_advisory_xact_lock(hashtext('site_content:' || p_key));
  select coalesce(max(version), 0) + 1 into v from site_content_versions where key = p_key;
  insert into site_content_versions(key, version, data, note) values (p_key, v, p_data, nullif(trim(p_note), ''));
  insert into site_content(key, data, updated_at) values (p_key, p_data, now())
  on conflict (key) do update set data = excluded.data, updated_at = now();
  return v;
end $$;

revoke all on function save_site_content(text, jsonb, text) from public;
grant execute on function save_site_content(text, jsonb, text) to authenticated;

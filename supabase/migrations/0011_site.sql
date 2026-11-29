-- Public website: landing texts, legal documents with full version history,
-- and terms acceptance stored on every card created by the public form.
-- Run after 0009_validate.sql.

-- ── Site texts (landing page). Readable by anyone through get_site_content(), editable by admins.
create table if not exists site_content (
  key text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table site_content enable row level security;
drop policy if exists admin_all on site_content;
create policy admin_all on site_content for all to authenticated using (is_admin()) with check (is_admin());

create or replace function get_site_content(p_key text) returns jsonb
language sql stable security definer set search_path = public as $$
  select data from site_content where key = p_key;
$$;

-- ── Legal documents (Termos, Privacidade). Append-only: every save is a new version.
create table if not exists legal_docs (
  id bigint generated always as identity primary key,
  slug text not null check (slug in ('termos', 'privacidade')),
  version int not null,
  title text not null,
  content text not null,            -- simple markdown: # headings, - lists, **bold**, blank line = paragraph
  note text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (slug, version)
);
alter table legal_docs enable row level security;
drop policy if exists admin_read on legal_docs;
create policy admin_read on legal_docs for select to authenticated using (is_admin());
-- no insert/update/delete policies: new versions only through save_legal_doc()

create or replace function save_legal_doc(p_slug text, p_title text, p_content text, p_note text default null) returns int
language plpgsql security definer set search_path = public as $$
declare v int;
begin
  if not is_admin() then raise exception 'not_allowed'; end if;
  if coalesce(trim(p_content), '') = '' or coalesce(trim(p_title), '') = '' then raise exception 'empty_document'; end if;
  if length(p_content) > 200000 then raise exception 'too_long'; end if;
  perform pg_advisory_xact_lock(hashtext('legal_docs:' || p_slug));
  select coalesce(max(version), 0) + 1 into v from legal_docs where slug = p_slug;
  insert into legal_docs(slug, version, title, content, note) values (p_slug, v, trim(p_title), p_content, nullif(trim(p_note), ''));
  return v;
end $$;

-- Latest version, public (no author information)
create or replace function get_legal_doc(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('slug', slug, 'version', version, 'title', title, 'content', content, 'updated_at', created_at)
  from legal_docs where slug = p_slug order by version desc limit 1;
$$;

-- ── Terms acceptance on cards
alter table cards add column if not exists terms_version int;
alter table cards add column if not exists terms_accepted_at timestamptz;

drop function if exists submit_public_form(text, jsonb, text, jsonb, boolean);

create or replace function submit_public_form(
  p_slug text, p_values jsonb, p_hp text default null, p_family jsonb default '[]'::jsonb, p_holder_needs boolean default true,
  p_terms_version int default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_pipe pipes;
  v_phase uuid;
  v_title_field uuid;
  v_holder uuid;
  v_card uuid;
  m jsonb;
  v_clean jsonb;
  v_title text;
  v_pos double precision;
  f record;
  v jsonb;
  a jsonb;
  v_is_member boolean;
  v_src jsonb;
  v_terms int;
  v_pp text[];
begin
  if coalesce(p_hp, '') <> '' then return null; end if;

  -- When terms are published, the person must accept the current version
  select max(version) into v_terms from legal_docs where slug = 'termos';
  if v_terms is not null and (p_terms_version is null or p_terms_version > v_terms or p_terms_version < 1) then
    raise exception 'terms_required';
  end if;
  if jsonb_typeof(coalesce(p_family, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_family, '[]'::jsonb)) > 10 then
    raise exception 'too_many_people';
  end if;

  select * into v_pipe from pipes where form_slug = p_slug;
  if not found then raise exception 'form_not_found'; end if;

  if (select count(*) from cards where pipe_id = v_pipe.id and created_via = 'public_form' and family_of is null
        and created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'too_many_requests';
  end if;

  select id into v_phase from phases where pipe_id = v_pipe.id order by position limit 1;
  if v_phase is null then raise exception 'pipe_has_no_phases'; end if;

  select id into v_title_field from fields
  where pipe_id = v_pipe.id and phase_id is null and type = 'short_text' order by position limit 1;

  -- per-person answers of a member never fall back to the holder's
  select coalesce(array_agg(id::text), '{}') into v_pp from fields where pipe_id = v_pipe.id and per_person;

  v_pos := coalesce((select max(position) from cards where phase_id = v_phase), 0);

  -- holder first (i = 0), then each member
  for i in 0 .. jsonb_array_length(coalesce(p_family, '[]'::jsonb)) loop
    v_is_member := i > 0;
    if v_is_member then
      m := p_family -> (i - 1);
      v_src := coalesce(m -> 'values', '{}'::jsonb);
    else
      v_src := p_values;
    end if;
    v_clean := '{}'::jsonb;
    v_title := null;

    for f in select * from fields where pipe_id = v_pipe.id and phase_id is null and type <> 'info' order by position loop
      if v_is_member and not f.per_person then continue; end if;
      -- conditions see the holder's shared answers too
      if not field_visible(f.conditions, case when v_is_member then (p_values - v_pp) || v_src else v_src end) then continue; end if;
      v := v_src -> f.id::text;

      if f.required and (v is null or v in ('""'::jsonb, '[]'::jsonb, 'null'::jsonb))
         and not (not v_is_member and not p_holder_needs and f.per_person and f.id <> v_title_field) then
        raise exception 'required_field_missing: %', f.label;
      end if;

      if v is not null and not valid_field_value(f.type, v) then
        raise exception 'invalid_value: %', f.label;
      end if;

      if v is not null then
        if f.type = 'attachment' then
          if jsonb_typeof(v) <> 'array' or jsonb_array_length(v) > 10 then raise exception 'invalid_attachment'; end if;
          for a in select * from jsonb_array_elements(v) loop
            if (a ->> 'path') not like 'incoming/%' or (a ->> 'path') like '%..%' then raise exception 'invalid_attachment'; end if;
          end loop;
        end if;
        v_clean := v_clean || jsonb_build_object(f.id::text, v);
      end if;
      if f.id = v_title_field then v_title := v #>> '{}'; end if;
    end loop;

    if pg_column_size(v_clean) > 200000 then raise exception 'payload_too_large'; end if;
    v_pos := v_pos + 1000;

    insert into cards(pipe_id, phase_id, title, "values", position, created_via, family_of, relation, terms_version, terms_accepted_at)
    values (
      v_pipe.id, v_phase, coalesce(nullif(trim(v_title), ''), 'Novo card'), v_clean, v_pos, 'public_form',
      case when v_is_member then v_holder end,
      case when v_is_member then left(coalesce(m ->> 'relation', 'outro'), 60)
           when not p_holder_needs and jsonb_array_length(coalesce(p_family, '[]'::jsonb)) > 0 then 'contato' end,
      case when v_terms is not null then p_terms_version end,
      case when v_terms is not null then now() end
    )
    returning id into v_card;
    if not v_is_member then v_holder := v_card; end if;

    insert into attachments(card_id, field_id, storage_path, file_name, mime, size_bytes)
    select v_card, (e.key)::uuid, x ->> 'path', coalesce(x ->> 'name', 'arquivo'), x ->> 'mime', (x ->> 'size')::int
    from jsonb_each(v_clean) e
    join fields fl on fl.id = (e.key)::uuid and fl.type = 'attachment'
    cross join lateral jsonb_array_elements(e.value) x;
  end loop;

  return v_holder;
end $$;

revoke all on function get_site_content(text) from public;
revoke all on function get_legal_doc(text) from public;
revoke all on function save_legal_doc(text, text, text, text) from public;
revoke all on function submit_public_form(text, jsonb, text, jsonb, boolean, int) from public;
grant execute on function get_site_content(text) to anon, authenticated;
grant execute on function get_legal_doc(text) to anon, authenticated;
grant execute on function save_legal_doc(text, text, text, text) to authenticated;
grant execute on function submit_public_form(text, jsonb, text, jsonb, boolean, int) to anon, authenticated;

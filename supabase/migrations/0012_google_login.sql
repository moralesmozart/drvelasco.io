-- Sign-in with Google only, for a private list of email addresses.
-- The list lives only in the database (table login_allowlist): it is never sent to the browser.
-- Fill it with supabase/private/login-allowlist.sql (not in the repo).
-- Then: Authentication → Hooks → "Before User Created" → Postgres → public.hook_before_user_created.
-- Run after 0010_team.sql.

create table if not exists login_allowlist (
  email text primary key check (email = lower(email))
);
alter table login_allowlist enable row level security;   -- no policies: unreadable through the API
revoke all on login_allowlist from anon, authenticated;

create or replace function is_allowed_email(p_email text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from login_allowlist where email = lower(trim(p_email)));
$$;
revoke all on function is_allowed_email(text) from public, anon, authenticated;

-- Auth hook: refuses to create any account whose email is not on the list (Google included).
-- The message is deliberately generic.
create or replace function hook_before_user_created(event jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if is_allowed_email(event -> 'user' ->> 'email') then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object('message', 'Acesso não autorizado.', 'http_code', 403));
end $$;

grant usage on schema public to supabase_auth_admin;
grant execute on function hook_before_user_created(jsonb) to supabase_auth_admin;
grant execute on function is_allowed_email(text) to supabase_auth_admin;
grant select on login_allowlist to supabase_auth_admin;
revoke execute on function hook_before_user_created(jsonb) from public, anon, authenticated;

-- Allowed people become admins automatically on their first sign-in
create or replace function add_allowed_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_allowed_email(new.email) then
    insert into app_admins(user_id) values (new.id) on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function add_allowed_admin() from public, anon, authenticated;

drop trigger if exists trg_add_allowed_admin on auth.users;
create trigger trg_add_allowed_admin after insert on auth.users for each row execute function add_allowed_admin();

-- Admin = on the team AND email still on the list (removing an email locks that person out at once)
create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from app_admins a join auth.users u on u.id = a.user_id
    where a.user_id = auth.uid() and is_allowed_email(u.email)
  );
$$;

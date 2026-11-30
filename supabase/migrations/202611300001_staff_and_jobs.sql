create schema app_private;
revoke all on schema app_private from public, anon, authenticated;

create table public.shops (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  time_zone text not null default 'Asia/Phnom_Penh',
  retention_days integer not null default 180 check (retention_days between 1 and 3650)
);

create table public.shop_memberships (
  shop_id uuid not null references public.shops on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null check (role in ('owner', 'staff')),
  active boolean not null default true,
  primary key (shop_id, user_id)
);
create index memberships_by_user on public.shop_memberships (user_id, shop_id) where active;

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops,
  customer_name text,
  contact text,
  device_make text not null,
  device_model text not null,
  reported_issue text not null,
  status text not null default 'received' check (status in ('received','in_repair','ready','collected','returned')),
  created_at timestamptz not null default clock_timestamp(),
  closed_at timestamptz,
  next_update_by timestamptz,
  unique (shop_id, id)
);
create index jobs_created on public.jobs (shop_id, created_at desc, id desc);
create index jobs_due on public.jobs (shop_id, next_update_by, id) where next_update_by is not null;

create table public.job_history (
  id bigint generated always as identity primary key,
  shop_id uuid not null references public.shops,
  job_id uuid,
  event text not null,
  actor_id uuid,
  actor_kind text not null default 'staff' check (actor_kind in ('staff','link_holder')),
  details jsonb not null default '{}',
  created_at timestamptz not null default clock_timestamp(),
  foreign key (shop_id, job_id) references public.jobs (shop_id, id)
);
create index job_history_order on public.job_history (shop_id, job_id, id desc);
create index public_updates on public.job_history (shop_id, job_id, id desc) where event = 'customer_update';

create function app_private.check_time_zone() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select from pg_catalog.pg_timezone_names where name = new.time_zone) then
    raise exception 'Invalid shop time zone' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger valid_shop_timezone before insert or update of time_zone on public.shops
for each row execute function app_private.check_time_zone();

create function public.is_staff(p_shop uuid, p_owner boolean default false)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.jwt()->>'aal' = 'aal2' and exists (
    select from public.shop_memberships m
    where m.shop_id = p_shop and m.user_id = auth.uid() and m.active
      and (not p_owner or m.role = 'owner')
  )
$$;

create function app_private.require_staff(p_shop uuid, p_owner boolean default false)
returns void language plpgsql stable set search_path = '' as $$
begin
  if public.is_staff(p_shop, p_owner) is distinct from true then
    raise exception 'Access denied' using errcode = '42501';
  end if;
end $$;

alter table public.shops enable row level security;
alter table public.shop_memberships enable row level security;
alter table public.jobs enable row level security;
alter table public.job_history enable row level security;
create policy read_shops on public.shops for select to authenticated using (public.is_staff(id));
create policy read_memberships on public.shop_memberships for select to authenticated
using ((user_id = (select auth.uid()) and active and (select auth.jwt()->>'aal') = 'aal2') or public.is_staff(shop_id, true));
create policy read_jobs on public.jobs for select to authenticated using (public.is_staff(shop_id));
create policy read_history on public.job_history for select to authenticated using (public.is_staff(shop_id));

revoke all on public.shops, public.shop_memberships, public.jobs, public.job_history from anon, authenticated;
grant select on public.shops, public.shop_memberships, public.jobs, public.job_history to authenticated;

create function public.create_job(p_shop uuid, p_name text, p_contact text, p_make text, p_model text, p_issue text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  perform app_private.require_staff(p_shop);
  if not coalesce(char_length(btrim(p_name)) between 1 and 100
    and char_length(btrim(p_contact)) between 1 and 150
    and char_length(btrim(p_make)) between 1 and 80
    and char_length(btrim(p_model)) between 1 and 80
    and char_length(btrim(p_issue)) between 1 and 1000, false) then
    raise exception 'Check the repair fields' using errcode = '22023';
  end if;
  insert into public.jobs (shop_id, customer_name, contact, device_make, device_model, reported_issue)
    values (p_shop, btrim(p_name), btrim(p_contact), btrim(p_make), btrim(p_model), btrim(p_issue)) returning id into new_id;
  insert into public.job_history (shop_id, job_id, event, actor_id, details)
    values (p_shop, new_id, 'status_changed', auth.uid(), '{"status":"received"}');
  return new_id;
end $$;

create function public.staff_team(p_shop uuid)
returns table (user_id uuid, email text, role text, active boolean)
language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.require_staff(p_shop, true);
  return query select m.user_id, u.email::text, m.role, m.active
    from public.shop_memberships m join auth.users u on u.id = m.user_id where m.shop_id = p_shop
    order by u.email limit 100;
end $$;

create function public.set_staff_member(p_shop uuid, p_user uuid, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.require_staff(p_shop, true);
  if p_active then
    insert into public.shop_memberships (shop_id,user_id,role) values (p_shop,p_user,'staff')
    on conflict (shop_id,user_id) do update set active = true
      where shop_memberships.role = 'staff' and not shop_memberships.active;
  else
    update public.shop_memberships set active = false where shop_id = p_shop and user_id = p_user and role = 'staff' and active;
  end if;
  if found then
    insert into public.job_history (shop_id,event,actor_id,details)
    values (p_shop,'membership_changed',auth.uid(),jsonb_build_object('userId',p_user,'active',p_active));
  end if;
end $$;

create function public.find_staff_account(p_email text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id',id,'confirmed',email_confirmed_at is not null)
    from auth.users where lower(email) = lower(p_email) and not is_sso_user
$$;

revoke execute on function public.is_staff(uuid,boolean), public.create_job(uuid,text,text,text,text,text),
  public.staff_team(uuid), public.set_staff_member(uuid,uuid,boolean), public.find_staff_account(text)
  from public, anon, authenticated;
grant execute on function public.is_staff(uuid,boolean), public.create_job(uuid,text,text,text,text,text),
  public.staff_team(uuid), public.set_staff_member(uuid,uuid,boolean) to authenticated;
grant execute on function public.find_staff_account(text) to service_role;

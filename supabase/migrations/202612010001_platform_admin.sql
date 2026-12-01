alter table public.shops add column suspended boolean not null default false;

create table app_private.platform_admins (
  user_id uuid primary key references auth.users on delete cascade
);

create table app_private.platform_audit (
  id bigint generated always as identity primary key,
  actor_id uuid,
  subject_id uuid,
  shop_id uuid references public.shops,
  action text not null,
  created_at timestamptz not null default clock_timestamp()
);

alter table app_private.platform_admins enable row level security;
alter table app_private.platform_audit enable row level security;

create function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt()->>'aal' = 'aal2', false) and exists (
    select from app_private.platform_admins where user_id = auth.uid()
  )
$$;

create or replace function public.is_staff(p_shop uuid, p_owner boolean default false)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.jwt()->>'aal' = 'aal2'
    and not exists (select from app_private.platform_admins where user_id = auth.uid())
    and exists (
      select from public.shop_memberships m join public.shops s on s.id = m.shop_id
      where m.shop_id = p_shop and m.user_id = auth.uid() and m.active and not s.suspended
        and (not p_owner or m.role = 'owner')
    )
$$;

alter policy read_memberships on public.shop_memberships using (
  (user_id = (select auth.uid()) and active and public.is_staff(shop_id)) or public.is_staff(shop_id, true)
);

create function public.platform_shop_page(p_after uuid default null)
returns table (id uuid, name text, suspended boolean, member_count bigint, repair_count bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  return query
    select s.id,s.name,s.suspended,
      (select count(*) from public.shop_memberships m where m.shop_id = s.id and m.active),
      (select count(*) from public.jobs j where j.shop_id = s.id)
    from (select sh.id,sh.name,sh.suspended from public.shops sh
      where p_after is null or sh.id > p_after order by sh.id limit 51) s
    order by s.id;
end $$;

create function public.set_shop_suspension(p_shop uuid,p_suspended boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if p_suspended is null then raise exception 'Invalid suspension state' using errcode = '22023'; end if;
  if not public.consume_rate('platform:suspension:' || auth.uid()::text, 10) then
    raise exception 'Rate limit exceeded' using errcode = 'P4290';
  end if;
  update public.shops set suspended = p_suspended where id = p_shop and suspended <> p_suspended;
  if not found then return false; end if;
  insert into app_private.platform_audit (actor_id,shop_id,action)
  values (auth.uid(),p_shop,case when p_suspended then 'suspended' else 'reactivated' end);
  return true;
end $$;

create function app_private.audit_platform_role() returns trigger
language plpgsql set search_path = '' as $$
begin
  insert into app_private.platform_audit(actor_id,subject_id,action) values (
    auth.uid(), case when tg_op = 'DELETE' then old.user_id else new.user_id end,
    case when tg_op = 'DELETE' then 'platform_role_removed' else 'platform_role_granted' end
  );
  return null;
end $$;
create trigger audit_platform_role after insert or delete on app_private.platform_admins
for each row execute function app_private.audit_platform_role();

create or replace function public.customer_link_valid(p_job uuid,p_digest text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.customer_links l join public.shops s on s.id = l.shop_id
    where l.job_id = p_job and l.digest = p_digest and l.expires_at > statement_timestamp() and not s.suspended
  )
$$;

alter function public.customer_job(uuid,text) set schema app_private;
alter function public.customer_decide(uuid,text,integer,text) set schema app_private;
revoke all on function app_private.customer_job(uuid,text), app_private.customer_decide(uuid,text,integer,text)
from public, anon, authenticated, service_role;

alter function public.change_customer_link(uuid,uuid,text) set schema app_private;
revoke all on function app_private.change_customer_link(uuid,uuid,text) from public, anon, authenticated, service_role;

create function public.change_customer_link(p_shop uuid,p_job uuid,p_digest text) returns timestamptz
language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.lock_job(p_shop,p_job);
  if p_digest is not null and (
    not public.consume_rate('issue-link:staff:' || auth.uid()::text, 10)
    or not public.consume_rate('issue-link:shop:' || p_shop::text, 30)
  ) then
    raise exception 'Rate limit exceeded' using errcode = 'P4290';
  end if;
  return app_private.change_customer_link(p_shop,p_job,p_digest);
end $$;

create function public.customer_job(p_job uuid,p_digest text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.customer_link_valid(p_job,p_digest) then app_private.customer_job(p_job,p_digest) end
$$;

create function public.customer_decide(p_job uuid,p_digest text,p_version integer,p_decision text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.shops s join public.customer_links l on l.shop_id = s.id
    where l.job_id = p_job and l.digest = p_digest and not s.suspended for share of s;
  if not found then return 'invalid_link'; end if;
  return app_private.customer_decide(p_job,p_digest,p_version,p_decision);
end $$;

revoke all on function public.is_platform_admin(), public.platform_shop_page(uuid),
  public.set_shop_suspension(uuid,boolean), public.customer_job(uuid,text),
  public.customer_decide(uuid,text,integer,text), public.change_customer_link(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.is_platform_admin(), public.platform_shop_page(uuid),
  public.set_shop_suspension(uuid,boolean), public.change_customer_link(uuid,uuid,text) to authenticated;
grant execute on function public.customer_job(uuid,text), public.customer_decide(uuid,text,integer,text) to service_role;

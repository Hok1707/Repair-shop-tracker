create table public.quotes (
  shop_id uuid not null,
  job_id uuid not null,
  version integer not null check (version > 0),
  scope text not null check (char_length(scope) between 1 and 1000),
  amount_minor integer not null check (amount_minor between 0 and 2000000000),
  currency text not null check (currency in ('USD','KHR')),
  decision text check (decision in ('approved','declined')),
  decided_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  primary key (shop_id,job_id,version),
  foreign key (shop_id,job_id) references public.jobs (shop_id,id)
);
alter table public.quotes enable row level security;
create policy read_quotes on public.quotes for select to authenticated using (public.is_staff(shop_id));
revoke all on public.quotes from anon, authenticated;
grant select on public.quotes to authenticated;

create function public.issue_quote(p_shop uuid,p_job uuid,p_scope text,p_amount integer,p_currency text) returns integer
language plpgsql security definer set search_path = '' as $$
declare j public.jobs; next_version integer;
begin
  j := app_private.lock_job(p_shop,p_job);
  if j.closed_at is not null or j.status = 'ready' then
    raise exception 'Quote changes are available before pickup readiness' using errcode = '22023';
  end if;
  select coalesce(max(version),0) + 1 into next_version from public.quotes where shop_id = p_shop and job_id = p_job;
  insert into public.quotes (shop_id,job_id,version,scope,amount_minor,currency)
    values (p_shop,p_job,next_version,btrim(p_scope),p_amount,p_currency);
  insert into public.job_history (shop_id,job_id,event,actor_id,details)
    values (p_shop,p_job,'quote_issued',auth.uid(),jsonb_build_object('version',next_version));
  return next_version;
end $$;

create function public.change_repair_status(p_shop uuid,p_job uuid,p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs; current_decision text; closed timestamptz;
begin
  j := app_private.lock_job(p_shop,p_job);
  if p_status is null or not (
    (j.status = 'received' and p_status in ('in_repair','returned'))
    or (j.status = 'in_repair' and p_status in ('ready','returned'))
    or (j.status = 'ready' and p_status in ('collected','returned'))
  ) then raise exception 'This status change is unavailable' using errcode = '22023'; end if;
  if p_status in ('in_repair','ready') then
    select decision into current_decision from public.quotes where shop_id = p_shop and job_id = p_job order by version desc limit 1;
    if current_decision is distinct from 'approved' then
      raise exception 'The current quote requires approval' using errcode = '22023';
    end if;
  end if;
  if p_status in ('collected','returned') then
    closed := clock_timestamp();
    perform app_private.resolve_commitment(j,'closed',closed);
  end if;
  update public.jobs set status = p_status,closed_at = closed,
    next_update_by = case when closed is null then next_update_by else null end
    where shop_id = p_shop and id = p_job;
  insert into public.job_history (shop_id,job_id,event,actor_id,details)
    values (p_shop,p_job,'status_changed',auth.uid(),jsonb_build_object('status',p_status));
end $$;

create function public.customer_job(p_job uuid,p_digest text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'status',j.status,
    'timeZone',s.time_zone,
    'nextUpdateBy',j.next_update_by,
    'updates',coalesce((
      select jsonb_agg(jsonb_build_object('message',h.details->>'message','at',h.created_at) order by h.id desc)
      from (select id,details,created_at from public.job_history
        where shop_id = j.shop_id and job_id = j.id and event = 'customer_update'
        order by id desc limit 20) h
    ),'[]'::jsonb),
    'quote',(
      select jsonb_build_object('version',q.version,'scope',q.scope,'amount_minor',q.amount_minor,'currency',q.currency,'decision',q.decision)
      from public.quotes q where q.shop_id = j.shop_id and q.job_id = j.id order by q.version desc limit 1
    )
  )
  from public.customer_links l
    join public.jobs j on j.id = l.job_id and j.shop_id = l.shop_id
    join public.shops s on s.id = j.shop_id
  where l.job_id = p_job and l.digest = p_digest and l.expires_at > statement_timestamp()
$$;

create function public.customer_decide(p_job uuid,p_digest text,p_version integer,p_decision text) returns text
language plpgsql security definer set search_path = '' as $$
declare j public.jobs; q public.quotes; shop uuid;
begin
  if p_decision is null or p_decision not in ('approved','declined') or p_version is null then return 'conflict'; end if;
  select shop_id into shop from public.customer_links
    where job_id = p_job and digest = p_digest and expires_at > clock_timestamp();
  if not found then return 'invalid_link'; end if;
  select * into j from public.jobs where id = p_job and shop_id = shop for update;
  if not found or not exists (select from public.customer_links
    where job_id = p_job and shop_id = shop and digest = p_digest and expires_at > clock_timestamp()) then
    return 'invalid_link';
  end if;
  select * into q from public.quotes where shop_id = shop and job_id = p_job order by version desc limit 1;
  if not found or q.version <> p_version then return 'conflict'; end if;
  if q.decision = p_decision then return 'already_recorded'; end if;
  if q.decision is not null or j.closed_at is not null then return 'conflict'; end if;
  update public.quotes set decision = p_decision,decided_at = clock_timestamp()
    where shop_id = shop and job_id = p_job and version = p_version;
  insert into public.job_history (shop_id,job_id,event,actor_kind,details)
    values (shop,p_job,'quote_decided','link_holder',jsonb_build_object('version',p_version,'decision',p_decision));
  return 'recorded';
end $$;

revoke execute on function public.issue_quote(uuid,uuid,text,integer,text),public.change_repair_status(uuid,uuid,text),
  public.customer_job(uuid,text),public.customer_decide(uuid,text,integer,text)
  from public, anon, authenticated;
grant execute on function public.issue_quote(uuid,uuid,text,integer,text),public.change_repair_status(uuid,uuid,text) to authenticated;
grant execute on function public.customer_job(uuid,text),public.customer_decide(uuid,text,integer,text) to service_role;

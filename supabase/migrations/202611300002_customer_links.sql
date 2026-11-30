create table public.customer_links (
  digest text primary key check (digest ~ '^[a-f0-9]{64}$'),
  shop_id uuid not null,
  job_id uuid not null unique,
  expires_at timestamptz not null,
  foreign key (shop_id,job_id) references public.jobs (shop_id,id) on delete cascade
);
alter table public.customer_links enable row level security;
revoke all on public.customer_links from anon, authenticated;

create table app_private.rate_windows (
  bucket text not null,
  starts_at timestamptz not null,
  attempts integer not null,
  primary key (bucket, starts_at)
);
create index rate_windows_age on app_private.rate_windows (starts_at);

create function public.consume_rate(p_bucket text, p_limit integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare uses integer;
begin
  if p_bucket is null or length(p_bucket) > 160 or p_limit not between 1 and 1000 then return false; end if;
  insert into app_private.rate_windows (bucket,starts_at,attempts)
  values (p_bucket,date_trunc('minute',clock_timestamp()),1)
  on conflict (bucket,starts_at) do update set attempts = rate_windows.attempts + 1
    where rate_windows.attempts < p_limit
  returning attempts into uses;
  return uses is not null;
end $$;

create function public.prune_rate_windows() returns void
language sql security definer set search_path = '' as $$
  delete from app_private.rate_windows where starts_at < now() - interval '1 day'
$$;

create function app_private.lock_job(p_shop uuid,p_job uuid) returns public.jobs
language plpgsql set search_path = '' as $$
declare j public.jobs;
begin
  perform app_private.require_staff(p_shop);
  select * into j from public.jobs where id = p_job and shop_id = p_shop for update;
  if not found then raise exception 'Repair not available' using errcode = '42501'; end if;
  return j;
end $$;

create function public.change_customer_link(p_shop uuid,p_job uuid,p_digest text) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare expiry timestamptz;
begin
  perform app_private.lock_job(p_shop,p_job);
  delete from public.customer_links where shop_id = p_shop and job_id = p_job;
  if p_digest is not null then
    expiry := clock_timestamp() + interval '30 days';
    insert into public.customer_links (digest,shop_id,job_id,expires_at) values (p_digest,p_shop,p_job,expiry);
    insert into public.job_history (shop_id,job_id,event,actor_id)
      values (p_shop,p_job,'link_issued',auth.uid());
  else
    insert into public.job_history (shop_id,job_id,event,actor_id)
      values (p_shop,p_job,'link_revoked',auth.uid());
  end if;
  return expiry;
end $$;

create function public.customer_link_valid(p_job uuid,p_digest text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.customer_links
    where job_id = p_job and digest = p_digest and expires_at > statement_timestamp())
$$;

create function app_private.resolve_commitment(j public.jobs, p_resolution text, p_at timestamptz)
returns void language plpgsql set search_path = '' as $$
begin
  if j.next_update_by is not null then
    insert into public.job_history (shop_id,job_id,event,actor_id,details,created_at)
    values (j.shop_id,j.id,'commitment_resolved',auth.uid(),
      jsonb_build_object('deadline',j.next_update_by,'resolution',p_resolution,'outcome',
        case when p_resolution = 'published' and p_at <= j.next_update_by then 'on_time'
             when p_at > j.next_update_by then 'missed' else 'cancelled' end),p_at);
  end if;
end $$;

create function public.change_next_update(p_shop uuid,p_job uuid,p_due timestamptz,p_message text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare j public.jobs; changed_at timestamptz;
begin
  j := app_private.lock_job(p_shop,p_job);
  changed_at := clock_timestamp();
  if j.closed_at is not null or (p_due is not null and (not isfinite(p_due) or p_due < changed_at or p_due > changed_at + interval '1 year')) then
    raise exception 'Choose a future deadline on an open repair' using errcode = '22023';
  end if;
  if p_message is not null and char_length(btrim(p_message)) not between 1 and 1000 then
    raise exception 'Enter an update of 1 to 1000 characters' using errcode = '22023';
  end if;
  if p_message is null and p_due is not distinct from j.next_update_by then return; end if;
  perform app_private.resolve_commitment(j,case when p_message is not null then 'published' when p_due is null then 'removed' else 'replaced' end,changed_at);
  if p_message is not null then
    insert into public.job_history (shop_id,job_id,event,actor_id,details,created_at)
    values (p_shop,p_job,'customer_update',auth.uid(),jsonb_build_object('message',btrim(p_message)),changed_at);
  end if;
  update public.jobs set next_update_by = p_due where shop_id = p_shop and id = p_job;
  if p_due is not null then
    insert into public.job_history (shop_id,job_id,event,actor_id,details,created_at)
    values (p_shop,p_job,'commitment_set',auth.uid(),jsonb_build_object('deadline',p_due),changed_at);
  end if;
end $$;

create function public.staff_job_page(p_shop uuid,p_filter text,p_at timestamptz,p_id uuid)
returns table (id uuid,device_make text,device_model text,status text,created_at timestamptz,next_update_by timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare shop_zone text; current_timepoint timestamptz := statement_timestamp(); next_day timestamptz;
begin
  perform app_private.require_staff(p_shop);
  if p_filter in ('due_today','overdue') then
    select time_zone into shop_zone from public.shops where shops.id = p_shop;
    next_day := (((current_timepoint at time zone shop_zone)::date + 1)::timestamp at time zone shop_zone);
    return query select j.id,j.device_make,j.device_model,j.status,j.created_at,j.next_update_by
      from public.jobs j where j.shop_id = p_shop and j.closed_at is null and j.next_update_by is not null
      and (case when p_filter = 'overdue' then j.next_update_by < current_timepoint
           else j.next_update_by >= current_timepoint and j.next_update_by < next_day end)
      and (p_at is null or (j.next_update_by,j.id) > (p_at,p_id))
      order by j.next_update_by,j.id limit 51;
  else
    return query select j.id,j.device_make,j.device_model,j.status,j.created_at,j.next_update_by
      from public.jobs j where j.shop_id = p_shop and (p_filter = 'all' or j.status = p_filter)
      and (p_at is null or (j.created_at,j.id) < (p_at,p_id))
      order by j.created_at desc,j.id desc limit 51;
  end if;
end $$;

revoke execute on function public.change_customer_link(uuid,uuid,text),
  public.change_next_update(uuid,uuid,timestamptz,text), public.staff_job_page(uuid,text,timestamptz,uuid),
  public.consume_rate(text,integer), public.prune_rate_windows(), public.customer_link_valid(uuid,text) from public, anon, authenticated;
grant execute on function public.change_customer_link(uuid,uuid,text),
  public.change_next_update(uuid,uuid,timestamptz,text), public.staff_job_page(uuid,text,timestamptz,uuid) to authenticated;
grant execute on function public.consume_rate(text,integer), public.prune_rate_windows(), public.customer_link_valid(uuid,text) to service_role;

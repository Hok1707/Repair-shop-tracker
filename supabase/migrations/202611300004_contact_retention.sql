create function public.delete_customer_contact(p_shop uuid,p_job uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs; days integer;
begin
  perform app_private.require_staff(p_shop,true);
  j := app_private.lock_job(p_shop,p_job);
  select retention_days into days from public.shops where id = p_shop;
  if j.closed_at is null or clock_timestamp() < j.closed_at + make_interval(days => days) then
    raise exception 'Contact retention period has not elapsed' using errcode = '22023';
  end if;
  if j.customer_name is null and j.contact is null then return; end if;
  update public.jobs set customer_name = null,contact = null where shop_id = p_shop and id = p_job;
  insert into public.job_history (shop_id,job_id,event,actor_id) values (p_shop,p_job,'contact_removed',auth.uid());
end $$;
revoke execute on function public.delete_customer_contact(uuid,uuid) from public, anon, authenticated;
grant execute on function public.delete_customer_contact(uuid,uuid) to authenticated;

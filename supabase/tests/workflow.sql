begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(3);
select has_table('public', 'jobs', 'jobs migration applied');
select has_function('public', 'customer_job', array['uuid','text'], 'customer projection is available');
select has_function('public', 'customer_decide', array['uuid','text','integer','text'], 'quote decisions have a database transaction boundary');
select * from finish();
rollback;

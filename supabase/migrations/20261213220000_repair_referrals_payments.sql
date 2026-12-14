create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_cron;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'customer' check (role in ('customer', 'worker')),
  worker_verified boolean not null default false,
  referral_code text not null unique default upper(substr(encode(extensions.gen_random_bytes(6), 'hex'), 1, 10)),
  referred_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users (id) on delete restrict,
  worker_id uuid not null references auth.users (id) on delete restrict,
  status text not null default 'requested'
    check (status in ('requested', 'accepted', 'in_progress', 'awaiting_customer_confirmation', 'completed', 'disputed', 'cancelled')),
  service_address text not null,
  description text not null,
  amount numeric(12, 2) not null default 0 check (amount >= 0),
  discount_amount numeric(12, 2) not null default 0 check (discount_amount >= 0 and discount_amount <= amount),
  total_due numeric(12, 2) generated always as (amount - discount_amount) stored,
  payment_method text not null default 'cod' check (payment_method in ('cod', 'razorpay')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'worker_reported_paid')),
  razorpay_payment_url text,
  payment_reference text,
  completion_photo_path text,
  worker_completed_at timestamptz,
  auto_confirm_at timestamptz,
  confirmed_at timestamptz,
  disputed_at timestamptz,
  referral_reward_id bigint,
  created_at timestamptz not null default now(),
  check (payment_method <> 'razorpay' or razorpay_payment_url is null or razorpay_payment_url ~ '^https://(rzp\.io|pay\.razorpay\.com|checkout\.razorpay\.com)/'),
  check (
    (status in ('awaiting_customer_confirmation', 'completed', 'disputed') and completion_photo_path is not null)
    or status not in ('awaiting_customer_confirmation', 'completed', 'disputed')
  )
);

create table public.referral_rewards (
  id bigint generated always as identity primary key,
  referrer_id uuid not null references auth.users (id) on delete cascade,
  referred_user_id uuid not null unique references auth.users (id) on delete cascade,
  qualified_job_id uuid not null unique references public.jobs (id) on delete restrict,
  discount_percent integer not null default 10 check (discount_percent = 10),
  earned_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '9 months'),
  redeemed_job_id uuid unique references public.jobs (id) on delete set null,
  redeemed_at timestamptz
);

alter table public.jobs
  add constraint jobs_referral_reward_id_fkey
  foreign key (referral_reward_id) references public.referral_rewards (id) on delete set null;

create index jobs_customer_created_idx on public.jobs (customer_id, created_at desc);
create index jobs_worker_created_idx on public.jobs (worker_id, created_at desc);
create index jobs_auto_confirm_idx on public.jobs (auto_confirm_at) where status = 'awaiting_customer_confirmation';
create index referral_rewards_available_idx on public.referral_rewards (referrer_id, expires_at) where redeemed_job_id is null;

alter table public.profiles enable row level security;
alter table public.jobs enable row level security;
alter table public.referral_rewards enable row level security;

create policy "Profiles are visible to their owner"
  on public.profiles for select to authenticated
  using (id = auth.uid() or (role = 'worker' and worker_verified));

create policy "Customers and workers can read their jobs"
  on public.jobs for select to authenticated
  using (customer_id = auth.uid() or worker_id = auth.uid());

create policy "Customers can create requests for themselves"
  on public.jobs for insert to authenticated
  with check (
    customer_id = auth.uid()
    and status = 'requested'
    and amount = 0
    and discount_amount = 0
    and payment_status = 'unpaid'
    and completion_photo_path is null
    and exists (
      select 1 from public.profiles p
      where p.id = worker_id and p.role = 'worker' and p.worker_verified
    )
  );

create policy "Referrers can read their own rewards"
  on public.referral_rewards for select to authenticated
  using (referrer_id = auth.uid());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('work-completion', 'work-completion', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = false, file_size_limit = 10485760, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

create policy "Workers upload completion photos for their jobs"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'work-completion'
    and name ~ '^[0-9a-fA-F-]{36}/[^/]+$'
    and exists (
      select 1 from public.jobs j
      where j.id::text = split_part(name, '/', 1)
        and j.worker_id = auth.uid()
        and j.status in ('accepted', 'in_progress')
    )
  );

create policy "Job participants view completion photos"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'work-completion'
    and name ~ '^[0-9a-fA-F-]{36}/[^/]+$'
    and exists (
      select 1 from public.jobs j
      where j.id::text = split_part(name, '/', 1)
        and auth.uid() in (j.customer_id, j.worker_id)
    )
  );

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_referral_code text;
  v_referrer_id uuid;
begin
  v_referral_code := nullif(upper(trim(new.raw_user_meta_data ->> 'referral_code')), '');
  if v_referral_code is not null then
    select id into v_referrer_id
    from public.profiles
    where referral_code = v_referral_code;
    if v_referrer_id is null or v_referrer_id = new.id then
      raise exception 'Referral code is invalid.';
    end if;
  end if;

  insert into public.profiles (id, referred_by)
  values (new.id, v_referrer_id);
  return new;
end;
$$;

create trigger on_auth_user_created_create_profile
  after insert on auth.users
  for each row execute procedure public.create_profile_for_new_user();

create or replace function public.accept_job(
  p_job_id uuid,
  p_amount numeric,
  p_payment_method text,
  p_razorpay_payment_url text default null
)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null or p_amount <= 0
    or p_payment_method not in ('cod', 'razorpay')
    or (p_payment_method = 'razorpay' and coalesce(p_razorpay_payment_url, '') !~ '^https://(rzp\.io|pay\.razorpay\.com|checkout\.razorpay\.com)/')
    or (p_payment_method = 'cod' and p_razorpay_payment_url is not null) then
    raise exception 'Enter a valid quote and direct payment method.';
  end if;

  update public.jobs j
  set status = 'accepted',
      amount = p_amount,
      payment_method = p_payment_method,
      razorpay_payment_url = p_razorpay_payment_url
  where j.id = p_job_id
    and j.worker_id = auth.uid()
    and j.status = 'requested'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'worker' and p.worker_verified
    );
  if not found then raise exception 'This request cannot be accepted by your account.'; end if;
end;
$$;

create or replace function public.start_job(p_job_id uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  update public.jobs
  set status = 'in_progress'
  where id = p_job_id and worker_id = auth.uid() and status = 'accepted';
  if not found then raise exception 'This job cannot be started by your account.'; end if;
end;
$$;

create or replace function public.update_razorpay_payment_link(p_job_id uuid, p_payment_url text)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if coalesce(p_payment_url, '') !~ '^https://(rzp\.io|pay\.razorpay\.com|checkout\.razorpay\.com)/' then
    raise exception 'Enter a hosted Razorpay payment link.';
  end if;
  update public.jobs
  set razorpay_payment_url = p_payment_url
  where id = p_job_id
    and worker_id = auth.uid()
    and payment_method = 'razorpay'
    and status in ('accepted', 'in_progress')
    and payment_status = 'unpaid';
  if not found then raise exception 'This payment link cannot be updated by your account.'; end if;
end;
$$;

create or replace function public.try_award_referral_reward(p_job_id uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_customer_id uuid;
  v_referrer_id uuid;
begin
  select customer_id into v_customer_id
  from public.jobs
  where id = p_job_id and status = 'completed' and payment_status = 'worker_reported_paid';
  if v_customer_id is null then return; end if;

  select referred_by into v_referrer_id
  from public.profiles
  where id = v_customer_id;
  if v_referrer_id is null then return; end if;

  insert into public.referral_rewards (referrer_id, referred_user_id, qualified_job_id)
  values (v_referrer_id, v_customer_id, p_job_id)
  on conflict (referred_user_id) do nothing;
end;
$$;

create or replace function public.submit_job_completion(p_job_id uuid, p_photo_path text)
returns void
language plpgsql
security definer
set search_path = public, auth, storage
as $$
declare
  v_job public.jobs%rowtype;
begin
  if auth.uid() is null or p_photo_path !~ ('^' || p_job_id::text || '/[^/]+$') then
    raise exception 'A valid job photo is required.';
  end if;

  select * into v_job
  from public.jobs
  where id = p_job_id
  for update;
  if not found or v_job.worker_id <> auth.uid() or v_job.status not in ('accepted', 'in_progress') then
    raise exception 'This job cannot accept a completion photo from your account.';
  end if;
  if not exists (
    select 1 from storage.objects
    where bucket_id = 'work-completion' and name = p_photo_path
  ) then
    raise exception 'Upload the completion photo before submitting it.';
  end if;

  update public.jobs
  set status = 'awaiting_customer_confirmation',
      completion_photo_path = p_photo_path,
      worker_completed_at = now(),
      auto_confirm_at = now() + interval '48 hours'
  where id = p_job_id;
end;
$$;

create or replace function public.confirm_job_completion(p_job_id uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  update public.jobs
  set status = 'completed', confirmed_at = now(), auto_confirm_at = null
  where id = p_job_id
    and customer_id = auth.uid()
    and status = 'awaiting_customer_confirmation'
    and completion_photo_path is not null;
  if not found then raise exception 'This job is not awaiting your confirmation.'; end if;
  perform public.try_award_referral_reward(p_job_id);
end;
$$;

create or replace function public.dispute_job_completion(p_job_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if length(trim(coalesce(p_reason, ''))) < 10 then
    raise exception 'Explain the issue in at least 10 characters.';
  end if;
  update public.jobs
  set status = 'disputed', disputed_at = now(), auto_confirm_at = null
  where id = p_job_id
    and customer_id = auth.uid()
    and status = 'awaiting_customer_confirmation';
  if not found then raise exception 'This job cannot be disputed now.'; end if;
end;
$$;

create or replace function public.record_direct_payment_received(p_job_id uuid, p_reference text default null)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_job public.jobs%rowtype;
begin
  select * into v_job from public.jobs where id = p_job_id for update;
  if not found or v_job.worker_id <> auth.uid()
    or v_job.status not in ('awaiting_customer_confirmation', 'completed')
    or v_job.payment_status <> 'unpaid' then
    raise exception 'This payment cannot be updated by your account.';
  end if;
  if v_job.payment_method = 'razorpay' and nullif(trim(p_reference), '') is null then
    raise exception 'Enter the worker-reported Razorpay payment reference.';
  end if;

  update public.jobs
  set payment_status = 'worker_reported_paid',
      payment_reference = nullif(trim(p_reference), '')
  where id = p_job_id;
  perform public.try_award_referral_reward(p_job_id);
end;
$$;

create or replace function public.apply_referral_reward(p_job_id uuid)
returns numeric
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_job public.jobs%rowtype;
  v_reward public.referral_rewards%rowtype;
  v_discount numeric(12, 2);
begin
  select * into v_job from public.jobs where id = p_job_id for update;
  if not found or v_job.customer_id <> auth.uid() or v_job.status not in ('requested', 'accepted') or v_job.amount <= 0 then
    raise exception 'A quoted repair request is required to apply the reward.';
  end if;
  if v_job.referral_reward_id is not null then return v_job.discount_amount; end if;

  select * into v_reward
  from public.referral_rewards
  where referrer_id = auth.uid()
    and redeemed_job_id is null
    and expires_at > now()
  order by earned_at
  limit 1
  for update;
  if not found then raise exception 'No unexpired referral reward is available.'; end if;

  v_discount := round(v_job.amount * 0.10, 2);
  update public.jobs
  set discount_amount = v_discount, referral_reward_id = v_reward.id
  where id = p_job_id;
  update public.referral_rewards
  set redeemed_job_id = p_job_id, redeemed_at = now()
  where id = v_reward.id;
  return v_discount;
end;
$$;

create or replace function public.release_reward_for_cancelled_job()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' and new.referral_reward_id is not null then
    update public.referral_rewards
    set redeemed_job_id = null, redeemed_at = null
    where id = new.referral_reward_id and redeemed_job_id = new.id;
    new.referral_reward_id := null;
    new.discount_amount := 0;
  end if;
  return new;
end;
$$;

create trigger release_referral_reward_on_job_cancel
  before update of status on public.jobs
  for each row execute procedure public.release_reward_for_cancelled_job();

create or replace function public.auto_confirm_stale_jobs()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job_id uuid;
  v_confirmed integer := 0;
begin
  for v_job_id in
    select id from public.jobs
    where status = 'awaiting_customer_confirmation'
      and auto_confirm_at <= now()
    for update skip locked
  loop
    update public.jobs
    set status = 'completed', confirmed_at = now(), auto_confirm_at = null
    where id = v_job_id;
    perform public.try_award_referral_reward(v_job_id);
    v_confirmed := v_confirmed + 1;
  end loop;
  return v_confirmed;
end;
$$;

revoke all on function public.try_award_referral_reward(uuid) from public, anon, authenticated;
revoke all on function public.create_profile_for_new_user() from public, anon, authenticated;
revoke all on function public.auto_confirm_stale_jobs() from public, anon, authenticated;
revoke all on function public.accept_job(uuid, numeric, text, text) from public, anon;
revoke all on function public.start_job(uuid) from public, anon;
revoke all on function public.update_razorpay_payment_link(uuid, text) from public, anon;
revoke all on function public.submit_job_completion(uuid, text) from public, anon;
revoke all on function public.confirm_job_completion(uuid) from public, anon;
revoke all on function public.dispute_job_completion(uuid, text) from public, anon;
revoke all on function public.record_direct_payment_received(uuid, text) from public, anon;
revoke all on function public.apply_referral_reward(uuid) from public, anon;
revoke all on function public.release_reward_for_cancelled_job() from public, anon, authenticated;
grant execute on function public.auto_confirm_stale_jobs() to service_role;
grant execute on function public.submit_job_completion(uuid, text) to authenticated;
grant execute on function public.accept_job(uuid, numeric, text, text) to authenticated;
grant execute on function public.start_job(uuid) to authenticated;
grant execute on function public.update_razorpay_payment_link(uuid, text) to authenticated;
grant execute on function public.confirm_job_completion(uuid) to authenticated;
grant execute on function public.dispute_job_completion(uuid, text) to authenticated;
grant execute on function public.record_direct_payment_received(uuid, text) to authenticated;
grant execute on function public.apply_referral_reward(uuid) to authenticated;
grant select on public.profiles, public.jobs, public.referral_rewards to authenticated;
grant insert on public.jobs to authenticated;

select cron.schedule(
  'kalahub-auto-confirm-repairs',
  '*/5 * * * *',
  'select public.auto_confirm_stale_jobs();'
);

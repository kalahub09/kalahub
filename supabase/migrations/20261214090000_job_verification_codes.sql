create table public.job_verification_codes (
  job_id uuid primary key references public.jobs (id) on delete cascade,
  start_code_hash text,
  start_code_expires_at timestamptz,
  start_attempts smallint not null default 0 check (start_attempts between 0 and 5),
  start_verified_at timestamptz,
  completion_code_hash text,
  completion_code_expires_at timestamptz,
  completion_attempts smallint not null default 0 check (completion_attempts between 0 and 5),
  completion_verified_at timestamptz,
  check ((start_code_hash is null) = (start_code_expires_at is null)),
  check ((completion_code_hash is null) = (completion_code_expires_at is null))
);

alter table public.job_verification_codes enable row level security;
revoke all on table public.job_verification_codes from public, anon, authenticated;

create or replace function public.issue_job_start_code(p_job_id uuid)
returns text
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_customer_id uuid;
  v_status text;
  v_bytes bytea;
  v_value bigint;
  v_code text;
begin
  if auth.uid() is null then raise exception 'Sign in to request a job verification code.'; end if;

  select customer_id, status into v_customer_id, v_status
  from public.jobs
  where id = p_job_id
  for update;

  if not found or v_customer_id <> auth.uid() or v_status <> 'accepted' then
    raise exception 'A verification code is not available for this job.';
  end if;

  v_bytes := extensions.gen_random_bytes(4);
  v_value := get_byte(v_bytes, 0)::bigint * 16777216
    + get_byte(v_bytes, 1)::bigint * 65536
    + get_byte(v_bytes, 2)::bigint * 256
    + get_byte(v_bytes, 3)::bigint;
  v_code := lpad((v_value % 10000)::text, 4, '0');

  insert into public.job_verification_codes (
    job_id, start_code_hash, start_code_expires_at, start_attempts, start_verified_at
  )
  values (
    p_job_id,
    extensions.crypt(v_code, extensions.gen_salt('bf', 10)),
    now() + interval '15 minutes',
    0,
    null
  )
  on conflict (job_id) do update
  set start_code_hash = excluded.start_code_hash,
      start_code_expires_at = excluded.start_code_expires_at,
      start_attempts = 0,
      start_verified_at = null;

  return v_code;
end;
$$;

create or replace function public.start_job(p_job_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  raise exception 'A one-time customer start code is required.';
end;
$$;

create or replace function public.start_job(p_job_id uuid, p_code text)
returns text
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_job public.jobs%rowtype;
  v_codes public.job_verification_codes%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in to start this job.'; end if;

  select * into v_job
  from public.jobs
  where id = p_job_id and worker_id = auth.uid()
  for update;

  if not found then raise exception 'This job cannot be started by your account.'; end if;
  if v_job.status <> 'accepted' then return 'job_not_ready'; end if;

  select * into v_codes
  from public.job_verification_codes
  where job_id = p_job_id
  for update;

  if not found or v_codes.start_code_hash is null then return 'code_not_issued'; end if;
  if v_codes.start_code_expires_at <= now() then
    update public.job_verification_codes
    set start_code_hash = null, start_code_expires_at = null
    where job_id = p_job_id;
    return 'code_expired';
  end if;
  if v_codes.start_attempts >= 5 then return 'attempts_exhausted'; end if;

  if coalesce(p_code, '') !~ '^[0-9]{4}$'
    or extensions.crypt(p_code, v_codes.start_code_hash) <> v_codes.start_code_hash then
    update public.job_verification_codes
    set start_attempts = start_attempts + 1
    where job_id = p_job_id;
    if v_codes.start_attempts + 1 >= 5 then return 'attempts_exhausted'; end if;
    return 'invalid_code';
  end if;

  update public.jobs
  set status = 'in_progress'
  where id = p_job_id and worker_id = auth.uid() and status = 'accepted';
  if not found then return 'job_not_ready'; end if;

  update public.job_verification_codes
  set start_code_hash = null,
      start_code_expires_at = null,
      start_attempts = 0,
      start_verified_at = now()
  where job_id = p_job_id;

  return 'started';
end;
$$;

create or replace function public.submit_job_completion(p_job_id uuid, p_photo_path text)
returns void
language plpgsql
security definer
set search_path = pg_catalog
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
  if not found or v_job.worker_id <> auth.uid() or v_job.status <> 'in_progress' then
    raise exception 'Start this job with the customer code before submitting a completion photo.';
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

create or replace function public.issue_job_completion_code(p_job_id uuid)
returns text
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_customer_id uuid;
  v_status text;
  v_photo_path text;
  v_bytes bytea;
  v_value bigint;
  v_code text;
begin
  if auth.uid() is null then raise exception 'Sign in to request a completion code.'; end if;

  select customer_id, status, completion_photo_path
  into v_customer_id, v_status, v_photo_path
  from public.jobs
  where id = p_job_id
  for update;

  if not found or v_customer_id <> auth.uid()
    or v_status <> 'awaiting_customer_confirmation' or v_photo_path is null then
    raise exception 'A completion code is not available for this job.';
  end if;

  v_bytes := extensions.gen_random_bytes(4);
  v_value := get_byte(v_bytes, 0)::bigint * 16777216
    + get_byte(v_bytes, 1)::bigint * 65536
    + get_byte(v_bytes, 2)::bigint * 256
    + get_byte(v_bytes, 3)::bigint;
  v_code := lpad((v_value % 10000)::text, 4, '0');

  insert into public.job_verification_codes (
    job_id, completion_code_hash, completion_code_expires_at, completion_attempts, completion_verified_at
  )
  values (
    p_job_id,
    extensions.crypt(v_code, extensions.gen_salt('bf', 10)),
    now() + interval '15 minutes',
    0,
    null
  )
  on conflict (job_id) do update
  set completion_code_hash = excluded.completion_code_hash,
      completion_code_expires_at = excluded.completion_code_expires_at,
      completion_attempts = 0,
      completion_verified_at = null;

  return v_code;
end;
$$;

create or replace function public.confirm_job_completion_with_code(p_job_id uuid, p_code text)
returns text
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_job public.jobs%rowtype;
  v_codes public.job_verification_codes%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in to confirm this job.'; end if;

  select * into v_job
  from public.jobs
  where id = p_job_id and worker_id = auth.uid()
  for update;

  if not found then raise exception 'This job cannot be confirmed by your account.'; end if;
  if v_job.status <> 'awaiting_customer_confirmation' or v_job.completion_photo_path is null then
    return 'job_not_ready';
  end if;

  select * into v_codes
  from public.job_verification_codes
  where job_id = p_job_id
  for update;

  if not found or v_codes.completion_code_hash is null then return 'code_not_issued'; end if;
  if v_codes.completion_code_expires_at <= now() then
    update public.job_verification_codes
    set completion_code_hash = null, completion_code_expires_at = null
    where job_id = p_job_id;
    return 'code_expired';
  end if;
  if v_codes.completion_attempts >= 5 then return 'attempts_exhausted'; end if;

  if coalesce(p_code, '') !~ '^[0-9]{4}$'
    or extensions.crypt(p_code, v_codes.completion_code_hash) <> v_codes.completion_code_hash then
    update public.job_verification_codes
    set completion_attempts = completion_attempts + 1
    where job_id = p_job_id;
    if v_codes.completion_attempts + 1 >= 5 then return 'attempts_exhausted'; end if;
    return 'invalid_code';
  end if;

  update public.jobs
  set status = 'completed', confirmed_at = now(), auto_confirm_at = null
  where id = p_job_id
    and worker_id = auth.uid()
    and status = 'awaiting_customer_confirmation';
  if not found then return 'job_not_ready'; end if;

  update public.job_verification_codes
  set completion_code_hash = null,
      completion_code_expires_at = null,
      completion_attempts = 0,
      completion_verified_at = now()
  where job_id = p_job_id;

  perform public.try_award_referral_reward(p_job_id);
  return 'completed';
end;
$$;

create or replace function public.clear_terminal_job_verification_codes()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  if new.status in ('completed', 'disputed', 'cancelled') then
    update public.job_verification_codes
    set start_code_hash = null,
        start_code_expires_at = null,
        completion_code_hash = null,
        completion_code_expires_at = null
    where job_id = new.id;
  end if;
  return new;
end;
$$;

create trigger clear_terminal_job_verification_codes
  after update of status on public.jobs
  for each row
  when (new.status in ('completed', 'disputed', 'cancelled'))
  execute procedure public.clear_terminal_job_verification_codes();

revoke all on function public.issue_job_start_code(uuid) from public, anon;
revoke all on function public.start_job(uuid) from public, anon, authenticated;
revoke all on function public.start_job(uuid, text) from public, anon;
revoke all on function public.submit_job_completion(uuid, text) from public, anon;
revoke all on function public.issue_job_completion_code(uuid) from public, anon;
revoke all on function public.confirm_job_completion_with_code(uuid, text) from public, anon;
revoke all on function public.clear_terminal_job_verification_codes() from public, anon, authenticated;

grant execute on function public.issue_job_start_code(uuid) to authenticated;
grant execute on function public.start_job(uuid, text) to authenticated;
grant execute on function public.submit_job_completion(uuid, text) to authenticated;
grant execute on function public.issue_job_completion_code(uuid) to authenticated;
grant execute on function public.confirm_job_completion_with_code(uuid, text) to authenticated;

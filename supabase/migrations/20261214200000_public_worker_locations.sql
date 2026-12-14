alter table public.profiles
  add column if not exists display_name text,
  add column if not exists skill text,
  add column if not exists location_label text,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists location_updated_at timestamptz;

alter table public.profiles
  add constraint profiles_latitude_range
  check (latitude is null or (latitude >= -90 and latitude <= 90)),
  add constraint profiles_longitude_range
  check (longitude is null or (longitude >= -180 and longitude <= 180));

create or replace view public.public_worker_locations
with (security_invoker = false) as
select
  id,
  display_name,
  skill,
  location_label,
  latitude,
  longitude,
  location_updated_at
from public.profiles
where role = 'worker'
  and worker_verified
  and latitude is not null
  and longitude is not null;

revoke all on public.public_worker_locations from public, anon, authenticated;
grant select on public.public_worker_locations to anon, authenticated;

create or replace function public.update_worker_location(
  p_latitude double precision,
  p_longitude double precision,
  p_location_label text default null
)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null
    or p_latitude < -90 or p_latitude > 90
    or p_longitude < -180 or p_longitude > 180
    or coalesce(trim(p_location_label), '') = '' then
    raise exception 'Enter a valid worker location.';
  end if;

  update public.profiles
  set latitude = p_latitude,
      longitude = p_longitude,
      location_label = trim(p_location_label),
      location_updated_at = now()
  where id = auth.uid()
    and role = 'worker'
    and worker_verified;

  if not found then
    raise exception 'Only a verified worker can update this location.';
  end if;
end;
$$;

revoke all on function public.update_worker_location(double precision, double precision, text) from public, anon, authenticated;
grant execute on function public.update_worker_location(double precision, double precision, text) to authenticated;

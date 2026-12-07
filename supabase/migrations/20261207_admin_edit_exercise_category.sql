-- =============================================================================
-- Migration: Allow Joel (admin) to update an exercise's weight type (category)
-- Run in Supabase SQL Editor. Idempotent and safe to run multiple times.
-- =============================================================================

drop function if exists public.admin_rename_exercise(uuid, text, uuid);
drop function if exists public.admin_rename_exercise(uuid, text, uuid, text);

create or replace function public.admin_rename_exercise(
  target_exercise_id uuid,
  new_name text,
  acting_lifter_id uuid,
  new_body_group text default null,
  new_category text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_is_admin boolean;
  trimmed_name text;
  v_group text;
  v_category text;
begin
  select is_admin into actor_is_admin
  from public.lifters
  where id = acting_lifter_id and deleted_at is null;

  if coalesce(actor_is_admin, false) is not true then
    raise exception 'Vain Joel (ylläpitäjä) voi muokata liikkeitä.';
  end if;

  trimmed_name := btrim(coalesce(new_name, ''));
  if trimmed_name = '' then
    raise exception 'Anna liikkeen nimi.';
  end if;

  v_group := nullif(btrim(coalesce(new_body_group, '')), '');
  if v_group is not null and v_group not in ('upper', 'lower', 'core') then
    raise exception 'Virheellinen liikeryhmä.';
  end if;

  v_category := nullif(btrim(coalesce(new_category, '')), '');
  if v_category is not null and v_category not in (
    'pullup',
    'barbell',
    'smith',
    'dumbbell',
    'dumbbell_single',
    'bodyweight',
    'machine'
  ) then
    raise exception 'Virheellinen painotyyppi.';
  end if;

  if exists (
    select 1
    from public.exercises
    where id <> target_exercise_id
      and deleted_at is null
      and lower(btrim(name)) = lower(trimmed_name)
  ) then
    raise exception 'Liike "%" on jo olemassa.', trimmed_name;
  end if;

  update public.exercises
  set name = trimmed_name,
      body_group = coalesce(v_group, body_group),
      category = coalesce(v_category, category)
  where id = target_exercise_id and deleted_at is null;

  if not found then
    raise exception 'Liikettä ei löytynyt.';
  end if;
end;
$$;

grant execute on function public.admin_rename_exercise(uuid, text, uuid, text, text) to authenticated;

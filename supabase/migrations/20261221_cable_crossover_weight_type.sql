-- =============================================================================
-- Barbell Buddy — Migration: Add 'cable_crossover' exercise weight type (Ristitalja kg / puoli)
-- Safe to run multiple times (idempotent) in the Supabase SQL Editor.
-- =============================================================================

-- 1. Expand exercises.category check constraint to support 'cable_crossover'
do $$
declare
  con record;
begin
  for con in
    select c.conname
    from pg_constraint c
    join pg_class t on c.conrelid = t.oid
    join pg_namespace n on t.relnamespace = n.oid
    where n.nspname = 'public'
      and t.relname = 'exercises'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%category%'
  loop
    execute format('alter table public.exercises drop constraint %I', con.conname);
  end loop;
end $$;

alter table public.exercises
  add constraint exercises_category_check
  check (category in ('pullup', 'barbell', 'smith', 'dumbbell', 'dumbbell_single', 'bodyweight', 'machine', 'cable_crossover'));

-- 2. Update add_or_restore_exercise RPC to accept 'cable_crossover'
create or replace function public.add_or_restore_exercise(
  new_name text,
  new_category text,
  new_body_group text default 'upper'
)
returns public.exercises
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trimmed text;
  v_cat text;
  v_group text;
  v_max_sort int;
  v_row public.exercises;
begin
  v_trimmed := btrim(coalesce(new_name, ''));
  if v_trimmed = '' then
    raise exception 'Anna liikkeen nimi.';
  end if;

  v_cat := btrim(coalesce(new_category, ''));
  if v_cat not in ('pullup', 'barbell', 'smith', 'dumbbell', 'dumbbell_single', 'bodyweight', 'machine', 'cable_crossover') then
    raise exception 'Virheellinen liikkeen kategoria.';
  end if;

  v_group := btrim(coalesce(nullif(new_body_group, ''), 'upper'));
  if v_group not in ('upper', 'lower', 'core') then
    raise exception 'Virheellinen liikkeen ryhmä.';
  end if;

  if exists (
    select 1
    from public.exercises
    where deleted_at is null
      and lower(btrim(name)) = lower(v_trimmed)
  ) then
    raise exception 'Liike "%" on jo olemassa.', v_trimmed;
  end if;

  select *
  into v_row
  from public.exercises
  where deleted_at is not null
    and lower(btrim(name)) = lower(v_trimmed)
    and category = v_cat
  order by deleted_at desc nulls last
  limit 1;

  if found then
    update public.exercises
    set deleted_at = null,
        name = v_trimmed,
        body_group = v_group
    where id = v_row.id
    returning * into v_row;
    return v_row;
  end if;

  select coalesce(max(sort_order), 0) into v_max_sort from public.exercises;

  insert into public.exercises (name, category, body_group, is_builtin, sort_order, deleted_at)
  values (v_trimmed, v_cat, v_group, false, v_max_sort + 1, null)
  returning * into v_row;

  return v_row;
end;
$$;

grant execute on function public.add_or_restore_exercise(text, text, text) to authenticated;

-- 3. Update admin_rename_exercise RPC to accept 'cable_crossover'
create or replace function public.admin_rename_exercise(
  target_exercise_id uuid,
  new_name text,
  acting_lifter_id uuid,
  new_body_group text default null,
  new_category text default null,
  new_is_per_side boolean default null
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
    'machine',
    'cable_crossover'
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
      category = coalesce(v_category, category),
      is_per_side = coalesce(new_is_per_side, is_per_side)
  where id = target_exercise_id and deleted_at is null;

  if not found then
    raise exception 'Liikettä ei löytynyt.';
  end if;
end;
$$;

grant execute on function public.admin_rename_exercise(uuid, text, uuid, text, text, boolean) to authenticated;

-- =============================================================================
-- Barbell Buddy — Migration: Add 'smith' exercise weight type (Tanko = 0 kg)
-- Safe to run multiple times (idempotent) in the Supabase SQL Editor.
-- =============================================================================

-- 1. Expand exercises.category check constraint to support 'smith'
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
  check (category in ('pullup', 'barbell', 'smith', 'dumbbell', 'dumbbell_single', 'bodyweight', 'machine'));

-- 2. Update add_or_restore_exercise RPC to accept 'smith'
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
  if v_cat not in ('pullup', 'barbell', 'smith', 'dumbbell', 'dumbbell_single', 'bodyweight', 'machine') then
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

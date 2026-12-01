-- =============================================================================
-- Barbell Buddy — Migration: Exercise Body Groups (Yläkroppa, Alakroppa, Keskikroppa)
-- Safe to run multiple times (idempotent) in the Supabase SQL Editor.
-- =============================================================================

-- 1. Add body_group column and backfill all existing exercises
alter table public.exercises
  add column if not exists body_group text;

update public.exercises
set body_group = case
  when category = 'pullup' then 'upper'
  when lower(btrim(name)) ~ '(vatsa|lankku|rutistus|voimapyörä|ab wheel|dragon flag|jalkojennosto|jalkojen nosto|polvien nosto|selänojennus|selän ojennus|alaselkä|kylki|vartalonkierto|kaapelikierto|russian twist|pallof|dead bug|bird dog|hollow|keskivartalo|keskikroppa|core|crunch|plank|sit-up|situp|leg raise|knee raise|back extension|hyperextension|woodchop)' then 'core'
  when lower(btrim(name)) ~ '(kyykky|maastaveto|mave|sjmv|suorin jaloin|romanialainen|sumoveto|jalka|reisi|reiden|pakara|lantio|pohje|prässi|askel|bulgarialainen|loitonnus|lähennys|hyvää huomenta|squat|deadlift|lunge|leg press|leg curl|leg extension|calf|glute|hip thrust|rdl|good morning|nordic|hamstring|quad)' then 'lower'
  else 'upper'
end
where body_group is null or body_group not in ('upper', 'lower', 'core');

alter table public.exercises
  alter column body_group set default 'upper',
  alter column body_group set not null;

-- 2. Enforce valid body_group check constraint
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
      and pg_get_constraintdef(c.oid) ilike '%body_group%'
  loop
    execute format('alter table public.exercises drop constraint %I', con.conname);
  end loop;
end $$;

alter table public.exercises
  add constraint exercises_body_group_check
  check (body_group in ('upper', 'lower', 'core'));

-- 3. Update add_or_restore_exercise RPC to accept body_group
drop function if exists public.add_or_restore_exercise(text, text);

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
  if v_cat not in ('pullup', 'barbell', 'dumbbell', 'dumbbell_single', 'bodyweight', 'machine') then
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

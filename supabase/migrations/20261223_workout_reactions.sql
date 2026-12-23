-- =============================================================================
-- Barbell Buddy — Migration: Add workout_reactions table for session & exercise emoji reactions
-- Safe to run multiple times (idempotent) in the Supabase SQL Editor.
-- =============================================================================

create table if not exists public.workout_reactions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  exercise_id uuid references public.exercises(id) on delete cascade,
  lifter_id uuid not null references public.lifters(id) on delete cascade,
  emoji text not null check (emoji in ('👍', '💪', '🔥', '😮', '😎', '💩')),
  created_at timestamptz not null default now()
);

create unique index if not exists idx_workout_reactions_session_unique
  on public.workout_reactions (session_id, lifter_id, emoji)
  where exercise_id is null;

create unique index if not exists idx_workout_reactions_exercise_unique
  on public.workout_reactions (session_id, exercise_id, lifter_id, emoji)
  where exercise_id is not null;

create index if not exists idx_workout_reactions_session
  on public.workout_reactions (session_id, exercise_id);

alter table public.workout_reactions enable row level security;

drop policy if exists "reactions_select_authenticated" on public.workout_reactions;
create policy "reactions_select_authenticated" on public.workout_reactions
  for select to authenticated using (true);

drop policy if exists "reactions_insert_authenticated" on public.workout_reactions;
create policy "reactions_insert_authenticated" on public.workout_reactions
  for insert to authenticated with check (true);

drop policy if exists "reactions_delete_authenticated" on public.workout_reactions;
create policy "reactions_delete_authenticated" on public.workout_reactions
  for delete to authenticated using (true);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'workout_reactions'
  ) then
    alter publication supabase_realtime add table public.workout_reactions;
  end if;
end $$;

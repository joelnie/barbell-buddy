import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AddSetInput,
  CreateSessionInput,
  DataStore,
  Exercise,
  ExerciseCategory,
  ExerciseGroup,
  Lifter,
  PullupMode,
  ReactionEmoji,
  StoreSnapshot,
  ToggleReactionInput,
  UpdateSetPatch,
  WorkoutReaction,
  WorkoutSession,
  WorkoutSet,
} from '../types/models';
import { verifyAdminPinHash } from './adminAuth';
import { computeSessionExpiryIso, formatLocalDate, isSessionActiveAt } from './dates';
import {
  compareExercisesAlphabetically,
  inferExerciseBodyGroup,
  isPerSideExercise,
  isValidExerciseCategory,
  isValidExerciseGroup,
  localizeExerciseName,
} from './finnish';
import { normalizeAndValidateSet } from './metrics';
import { isValidReactionEmoji } from './reactions';

interface LifterRow {
  id: string;
  name: string;
  avatar_color: string;
  is_admin: boolean;
  created_at: string;
  deleted_at?: string | null;
}

interface ExerciseRow {
  id: string;
  name: string;
  category: ExerciseCategory;
  body_group?: ExerciseGroup | null;
  is_per_side?: boolean | null;
  is_builtin: boolean;
  sort_order: number;
  created_at: string;
  deleted_at?: string | null;
}

interface SessionRow {
  id: string;
  session_date: string;
  status: 'active' | 'completed';
  created_by: string | null;
  started_at: string;
  ended_at: string | null;
  expires_at: string;
  deleted_at?: string | null;
}

interface ParticipantRow {
  session_id: string;
  lifter_id: string;
}

interface SetRow {
  id: string;
  session_id: string;
  lifter_id: string;
  exercise_id: string;
  pullup_mode: PullupMode | null;
  weight_kg: number | string | null;
  reps: number;
  logged_by: string | null;
  created_at: string;
}

interface ReactionRow {
  id: string;
  session_id: string;
  exercise_id: string | null;
  lifter_id: string;
  emoji: string;
  created_at: string;
}

export class SupabaseRealtimeStore implements DataStore {
  private readonly client: SupabaseClient;
  private readonly defaultCrewEmail: string;
  private channel: RealtimeChannel | null = null;
  private listeners = new Set<() => void>();
  private snapshot: StoreSnapshot;
  private refreshTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(url: string, anonKey: string, crewEmail = 'crew@barbellbuddy.app') {
    this.client = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    });
    this.defaultCrewEmail = crewEmail;
    this.snapshot = {
      lifters: [],
      exercises: [],
      sessions: [],
      sets: [],
      reactions: [],
      syncStatus: 'syncing',
      mode: 'supabase',
      authRequired: false,
      crewEmail,
    };
  }

  getSnapshot(): StoreSnapshot {
    return this.snapshot;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private updateSnapshot(partial: Partial<StoreSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...partial };
    for (const listener of this.listeners) {
      listener();
    }
  }

  async initialize(): Promise<void> {
    const { data } = await this.client.auth.getSession();
    if (!data.session) {
      this.updateSnapshot({ authRequired: true, syncStatus: 'offline' });
      return;
    }

    this.updateSnapshot({ authRequired: false, syncStatus: 'syncing' });
    await this.refresh();
    this.attachRealtime();
  }

  async signInCrew(password: string, emailOverride?: string): Promise<void> {
    const email = (emailOverride?.trim() || this.defaultCrewEmail).trim();
    const { error } = await this.client.auth.signInWithPassword({
      email,
      password,
    });
    if (error) {
      throw new Error(error.message || 'Virheellinen porukan salasana.');
    }
    this.updateSnapshot({ authRequired: false, syncStatus: 'syncing', crewEmail: email });
    await this.refresh();
    this.attachRealtime();
  }

  async signOutCrew(): Promise<void> {
    if (this.channel) {
      await this.client.removeChannel(this.channel);
      this.channel = null;
    }
    await this.client.auth.signOut();
    this.updateSnapshot({
      lifters: [],
      exercises: [],
      sessions: [],
      sets: [],
      reactions: [],
      authRequired: true,
      syncStatus: 'offline',
    });
  }

  private attachRealtime(): void {
    if (this.channel) return;

    const scheduleRefresh = () => {
      if (this.refreshTimer) clearTimeout(this.refreshTimer);
      this.refreshTimer = setTimeout(() => {
        void this.refresh();
      }, 80);
    };

    this.channel = this.client
      .channel('barbell-buddy-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'lifters' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'exercises' }, scheduleRefresh)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'workout_sessions' },
        scheduleRefresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'session_participants' },
        scheduleRefresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'workout_sets' },
        scheduleRefresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'workout_reactions' },
        scheduleRefresh,
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          this.updateSnapshot({ syncStatus: 'synced' });
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          this.updateSnapshot({ syncStatus: 'offline' });
        }
      });
  }

  async refresh(now: Date = new Date()): Promise<void> {
    if (this.snapshot.authRequired) return;

    const [liftersRes, exercisesRes, sessionsRes, participantsRes, setsRes, reactionsRes] =
      await Promise.all([
        this.client.from('lifters').select('*').order('created_at', { ascending: true }),
        this.client.from('exercises').select('*').order('sort_order', { ascending: true }),
        this.client
          .from('workout_sessions')
          .select('*')
          .order('session_date', { ascending: false })
          .order('started_at', { ascending: false }),
        this.client.from('session_participants').select('session_id, lifter_id'),
        this.client.from('workout_sets').select('*').order('created_at', { ascending: true }),
        this.client
          .from('workout_reactions')
          .select('*')
          .order('created_at', { ascending: true }),
      ]);

    if (
      liftersRes.error ||
      exercisesRes.error ||
      sessionsRes.error ||
      participantsRes.error ||
      setsRes.error
    ) {
      this.updateSnapshot({ syncStatus: 'offline' });
      return;
    }

    const participantsBySession = new Map<string, string[]>();
    for (const row of (participantsRes.data ?? []) as ParticipantRow[]) {
      const list = participantsBySession.get(row.session_id) ?? [];
      list.push(row.lifter_id);
      participantsBySession.set(row.session_id, list);
    }

    const rawLifters = (liftersRes.data ?? []) as LifterRow[];
    const lifters: Lifter[] = rawLifters
      .filter((r) => !r.deleted_at)
      .map((r) => {
        const isLegacyJulieColor =
          r.name.trim().toLowerCase() === 'julie' && r.avatar_color === '#f43f5e';
        if (isLegacyJulieColor) {
          void this.client.from('lifters').update({ avatar_color: '#ec4899' }).eq('id', r.id);
        }
        return {
          id: r.id,
          name: r.name,
          avatarColor: isLegacyJulieColor ? '#ec4899' : r.avatar_color,
          isAdmin: r.is_admin,
          createdAt: r.created_at,
          deletedAt: null,
        };
      });

    // Auto-seed starter lifter Tuomas once for existing cloud projects
    try {
      const tuomasSeedKey = 'bb_supabase_tuomas_seeded_v1';
      if (
        rawLifters.length > 0 &&
        !rawLifters.some((l) => l.name.trim().toLowerCase() === 'tuomas') &&
        typeof localStorage !== 'undefined' &&
        !localStorage.getItem(tuomasSeedKey)
      ) {
        localStorage.setItem(tuomasSeedKey, '1');
        const { data: createdTuomas } = await this.client
          .from('lifters')
          .insert({ name: 'Tuomas', avatar_color: '#f59e0b', is_admin: false })
          .select('*')
          .single();
        if (createdTuomas) {
          const t = createdTuomas as LifterRow;
          lifters.push({
            id: t.id,
            name: t.name,
            avatarColor: t.avatar_color,
            isAdmin: t.is_admin,
            createdAt: t.created_at,
            deletedAt: null,
          });
        }
      }
    } catch {
      // Ignore duplicate/offline seed errors
    }

    const activeLifterIds = new Set(lifters.map((l) => l.id));

    const exercises: Exercise[] = ((exercisesRes.data ?? []) as ExerciseRow[])
      .filter((r) => !r.deleted_at)
      .map((r) => ({
        id: r.id,
        name: localizeExerciseName(r.name),
        category: r.category,
        bodyGroup: isValidExerciseGroup(r.body_group)
          ? r.body_group
          : inferExerciseBodyGroup(r.name, r.category),
        isPerSide: typeof r.is_per_side === 'boolean' ? r.is_per_side : undefined,
        isBuiltin: r.is_builtin,
        sortOrder: r.sort_order,
        createdAt: r.created_at,
        deletedAt: null,
      }))
      .sort(compareExercisesAlphabetically);

    const activeExerciseIds = new Set(exercises.map((e) => e.id));

    const sessions: WorkoutSession[] = ((sessionsRes.data ?? []) as SessionRow[])
      .filter((r) => r.session_date !== '__deleted__')
      .map((r) => ({
        id: r.id,
        sessionDate: r.session_date,
        status: r.status,
        createdBy: r.created_by,
        participantIds: (participantsBySession.get(r.id) ?? []).filter((id) =>
          activeLifterIds.has(id),
        ),
        startedAt: r.started_at,
        endedAt: r.ended_at,
        expiresAt: r.expires_at,
        deletedAt: r.deleted_at ?? null,
      }))
      .filter((s) => s.participantIds.length > 0);

    const sets: WorkoutSet[] = ((setsRes.data ?? []) as SetRow[])
      .filter((r) => activeLifterIds.has(r.lifter_id) && activeExerciseIds.has(r.exercise_id))
      .map((r) => ({
        id: r.id,
        sessionId: r.session_id,
        lifterId: r.lifter_id,
        exerciseId: r.exercise_id,
        pullupMode: r.pullup_mode,
        weightKg: r.weight_kg === null ? null : Number(r.weight_kg),
        reps: r.reps,
        loggedBy: r.logged_by,
        createdAt: r.created_at,
      }));

    const reactions: WorkoutReaction[] = reactionsRes.error
      ? []
      : ((reactionsRes.data ?? []) as ReactionRow[])
          .filter(
            (r) =>
              activeLifterIds.has(r.lifter_id) &&
              (r.exercise_id === null || activeExerciseIds.has(r.exercise_id)) &&
              isValidReactionEmoji(r.emoji),
          )
          .map((r) => ({
            id: r.id,
            sessionId: r.session_id,
            exerciseId: r.exercise_id,
            lifterId: r.lifter_id,
            emoji: r.emoji as ReactionEmoji,
            createdAt: r.created_at,
          }));

    this.updateSnapshot({
      lifters,
      exercises,
      sessions,
      sets,
      reactions,
      syncStatus: 'synced',
    });

    await this.sweepExpiredSessions(now);
  }

  async sweepExpiredSessions(now: Date = new Date()): Promise<number> {
    const expired = this.snapshot.sessions.filter(
      (s) => !s.deletedAt && s.status === 'active' && !isSessionActiveAt(s, now),
    );
    if (expired.length === 0) return 0;

    await Promise.all(
      expired.map((s) =>
        this.client
          .from('workout_sessions')
          .update({ status: 'completed', ended_at: s.endedAt ?? s.expiresAt })
          .eq('id', s.id)
          .eq('status', 'active'),
      ),
    );

    const expiredIds = new Set(expired.map((s) => s.id));
    this.updateSnapshot({
      sessions: this.snapshot.sessions.map((s) =>
        expiredIds.has(s.id)
          ? { ...s, status: 'completed', endedAt: s.endedAt ?? s.expiresAt }
          : s,
      ),
    });

    return expired.length;
  }

  async createSession(input: CreateSessionInput): Promise<WorkoutSession> {
    const now = input.now ?? new Date();
    await this.sweepExpiredSessions(now);

    const uniqueParticipants = Array.from(new Set(input.participantIds.filter(Boolean)));
    if (uniqueParticipants.length === 0) {
      throw new Error('Valitse vähintään yksi treenaaja treeniin.');
    }

    for (const pid of uniqueParticipants) {
      const conflict = this.snapshot.sessions.find(
        (s) => isSessionActiveAt(s, now) && s.participantIds.includes(pid),
      );
      if (conflict) {
        const lifterName = this.snapshot.lifters.find((l) => l.id === pid)?.name ?? 'Treenaaja';
        throw new Error(`${lifterName} on jo käynnissä olevassa treenissä.`);
      }
    }

    const sessionDate = input.sessionDate ?? formatLocalDate(now);
    const expiresAt = computeSessionExpiryIso(sessionDate);

    const { data, error } = await this.client
      .from('workout_sessions')
      .insert({
        session_date: sessionDate,
        status: 'active',
        created_by: input.createdBy,
        started_at: now.toISOString(),
        expires_at: expiresAt,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'Treenin luonti epäonnistui.');
    }

    const row = data as SessionRow;
    const { error: partError } = await this.client.from('session_participants').insert(
      uniqueParticipants.map((lifterId) => ({
        session_id: row.id,
        lifter_id: lifterId,
      })),
    );

    if (partError) {
      throw new Error(partError.message);
    }

    await this.refresh(now);
    return (
      this.snapshot.sessions.find((s) => s.id === row.id) ?? {
        id: row.id,
        sessionDate,
        status: 'active',
        createdBy: input.createdBy,
        participantIds: uniqueParticipants,
        startedAt: row.started_at,
        endedAt: null,
        expiresAt,
      }
    );
  }

  async addParticipantToSession(
    sessionId: string,
    lifterId: string,
    now: Date = new Date(),
  ): Promise<void> {
    await this.sweepExpiredSessions(now);
    const conflict = this.snapshot.sessions.find(
      (s) => s.id !== sessionId && isSessionActiveAt(s, now) && s.participantIds.includes(lifterId),
    );
    if (conflict) {
      const lifterName = this.snapshot.lifters.find((l) => l.id === lifterId)?.name ?? 'Treenaaja';
      throw new Error(`${lifterName} on jo toisessa käynnissä olevassa treenissä.`);
    }

    const { error } = await this.client.from('session_participants').insert({
      session_id: sessionId,
      lifter_id: lifterId,
    });
    if (error) throw new Error(error.message);
    await this.refresh(now);
  }

  async endSession(sessionId: string, now: Date = new Date()): Promise<void> {
    const { error } = await this.client
      .from('workout_sessions')
      .update({ status: 'completed', ended_at: now.toISOString() })
      .eq('id', sessionId);
    if (error) throw new Error(error.message);
    await this.refresh(now);
  }

  async deleteSession(sessionId: string): Promise<void> {
    const nowIso = new Date().toISOString();
    const existing = this.snapshot.sessions.find((s) => s.id === sessionId);

    const { error } = await this.client
      .from('workout_sessions')
      .update({
        deleted_at: nowIso,
        status: 'completed',
        ended_at: existing?.endedAt ?? nowIso,
      })
      .eq('id', sessionId);

    if (error) throw new Error(error.message);
    await this.refresh();
  }

  async restoreSession(sessionId: string, actingLifterId: string): Promise<void> {
    const { error } = await this.client.rpc('admin_restore_session', {
      target_session_id: sessionId,
      acting_lifter_id: actingLifterId,
    });
    if (error) throw new Error(error.message);
    await this.refresh();
  }

  async addSet(input: AddSetInput): Promise<WorkoutSet> {
    const exercise = this.snapshot.exercises.find((e) => e.id === input.exerciseId);
    if (!exercise) throw new Error('Liikettä ei löytynyt.');

    const normalized = normalizeAndValidateSet(exercise, {
      pullupMode: input.pullupMode,
      weightKg: input.weightKg,
      reps: input.reps,
    });

    const { data, error } = await this.client
      .from('workout_sets')
      .insert({
        session_id: input.sessionId,
        lifter_id: input.lifterId,
        exercise_id: input.exerciseId,
        pullup_mode: normalized.pullupMode,
        weight_kg: normalized.weightKg,
        reps: normalized.reps,
        logged_by: input.loggedBy,
      })
      .select('*')
      .single();

    if (error || !data) throw new Error(error?.message ?? 'Sarjan tallennus epäonnistui.');
    const r = data as SetRow;
    await this.refresh();
    return {
      id: r.id,
      sessionId: r.session_id,
      lifterId: r.lifter_id,
      exerciseId: r.exercise_id,
      pullupMode: r.pullup_mode,
      weightKg: r.weight_kg === null ? null : Number(r.weight_kg),
      reps: r.reps,
      loggedBy: r.logged_by,
      createdAt: r.created_at,
    };
  }

  async updateSet(setId: string, patch: UpdateSetPatch): Promise<WorkoutSet> {
    const existing = this.snapshot.sets.find((s) => s.id === setId);
    if (!existing) throw new Error('Sarjaa ei löytynyt.');
    const exercise = this.snapshot.exercises.find((e) => e.id === existing.exerciseId);
    if (!exercise) throw new Error('Liikettä ei löytynyt.');

    const normalized = normalizeAndValidateSet(exercise, {
      pullupMode: patch.pullupMode !== undefined ? patch.pullupMode : existing.pullupMode,
      weightKg: patch.weightKg !== undefined ? patch.weightKg : existing.weightKg,
      reps: patch.reps,
    });

    const { data, error } = await this.client
      .from('workout_sets')
      .update({
        pullup_mode: normalized.pullupMode,
        weight_kg: normalized.weightKg,
        reps: normalized.reps,
      })
      .eq('id', setId)
      .select('*')
      .single();

    if (error || !data) throw new Error(error?.message ?? 'Sarjan päivitys epäonnistui.');
    const r = data as SetRow;
    await this.refresh();
    return {
      id: r.id,
      sessionId: r.session_id,
      lifterId: r.lifter_id,
      exerciseId: r.exercise_id,
      pullupMode: r.pullup_mode,
      weightKg: r.weight_kg === null ? null : Number(r.weight_kg),
      reps: r.reps,
      loggedBy: r.logged_by,
      createdAt: r.created_at,
    };
  }

  async deleteSet(setId: string): Promise<void> {
    const { error } = await this.client.from('workout_sets').delete().eq('id', setId);
    if (error) throw new Error(error.message);
    await this.refresh();
  }

  async toggleReaction(input: ToggleReactionInput): Promise<void> {
    if (!isValidReactionEmoji(input.emoji)) {
      throw new Error('Virheellinen reaktio.');
    }

    const exerciseId = input.exerciseId ?? null;
    let query = this.client
      .from('workout_reactions')
      .select('id')
      .eq('session_id', input.sessionId)
      .eq('lifter_id', input.lifterId)
      .eq('emoji', input.emoji);

    query = exerciseId === null ? query.is('exercise_id', null) : query.eq('exercise_id', exerciseId);

    const { data: existingRows, error: lookupError } = await query;
    if (lookupError) throw new Error(lookupError.message);

    if (existingRows && existingRows.length > 0) {
      const ids = existingRows.map((row: { id: string }) => row.id);
      const { error: deleteError } = await this.client
        .from('workout_reactions')
        .delete()
        .in('id', ids);
      if (deleteError) throw new Error(deleteError.message);
    } else {
      const { error: insertError } = await this.client.from('workout_reactions').insert({
        session_id: input.sessionId,
        exercise_id: exerciseId,
        lifter_id: input.lifterId,
        emoji: input.emoji,
      });
      if (insertError) throw new Error(insertError.message);
    }

    await this.refresh();
  }

  async addLifter(input: { name: string; avatarColor: string }): Promise<Lifter> {
    const trimmed = input.name.trim();
    if (!trimmed) throw new Error('Anna uuden käyttäjän nimi.');
    const color = input.avatarColor || '#10b981';

    const rpcRes = await this.client.rpc('add_or_restore_lifter', {
      new_name: trimmed,
      new_avatar_color: color,
    });

    if (!rpcRes.error && rpcRes.data) {
      const r = rpcRes.data as LifterRow;
      await this.refresh();
      return {
        id: r.id,
        name: r.name,
        avatarColor: r.avatar_color,
        isAdmin: r.is_admin,
        createdAt: r.created_at,
        deletedAt: null,
      };
    }

    if (rpcRes.error && rpcRes.error.code !== 'PGRST202') {
      throw new Error(rpcRes.error.message || 'Käyttäjän lisääminen epäonnistui.');
    }

    const { data, error } = await this.client
      .from('lifters')
      .insert({
        name: trimmed,
        avatar_color: color,
        is_admin: false,
      })
      .select('*')
      .single();

    if (error || !data) throw new Error(error?.message ?? 'Käyttäjän lisääminen epäonnistui.');
    const r = data as LifterRow;
    await this.refresh();
    return {
      id: r.id,
      name: r.name,
      avatarColor: r.avatar_color,
      isAdmin: r.is_admin,
      createdAt: r.created_at,
      deletedAt: null,
    };
  }

  async deleteLifter(targetLifterId: string, actingLifterId: string): Promise<void> {
    const { error } = await this.client.rpc('admin_delete_lifter', {
      target_lifter_id: targetLifterId,
      acting_lifter_id: actingLifterId,
    });
    if (error) throw new Error(error.message);
    await this.refresh();
  }

  async addExercise(input: {
    name: string;
    category: ExerciseCategory;
    bodyGroup?: ExerciseGroup;
    isPerSide?: boolean;
  }): Promise<Exercise> {
    const trimmed = input.name.trim();
    if (!trimmed) throw new Error('Anna liikkeen nimi.');
    const localizedName = localizeExerciseName(trimmed);
    const bodyGroup = isValidExerciseGroup(input.bodyGroup)
      ? input.bodyGroup
      : inferExerciseBodyGroup(localizedName, input.category);
    const explicitPerSide = typeof input.isPerSide === 'boolean' ? input.isPerSide : undefined;

    const mapRow = (r: ExerciseRow): Exercise => ({
      id: r.id,
      name: localizeExerciseName(r.name),
      category: r.category,
      bodyGroup: isValidExerciseGroup(r.body_group) ? r.body_group : bodyGroup,
      isPerSide: typeof r.is_per_side === 'boolean' ? r.is_per_side : undefined,
      isBuiltin: r.is_builtin,
      sortOrder: r.sort_order,
      createdAt: r.created_at,
      deletedAt: null,
    });

    const rpcRes = await this.client.rpc('add_or_restore_exercise', {
      new_name: localizedName,
      new_category: input.category,
      new_body_group: bodyGroup,
      new_is_per_side: explicitPerSide ?? null,
    });

    if (!rpcRes.error && rpcRes.data) {
      await this.refresh();
      return mapRow(rpcRes.data as ExerciseRow);
    }

    if (rpcRes.error?.code === 'PGRST202') {
      // If isPerSide is explicitly true and 4-arg RPC isn't installed yet, try direct insert with is_per_side first
      if (explicitPerSide === true) {
        const maxSort = this.snapshot.exercises.reduce((m, e) => Math.max(m, e.sortOrder), 0);
        const directRes = await this.client
          .from('exercises')
          .insert({
            name: localizedName,
            category: input.category,
            body_group: bodyGroup,
            is_per_side: true,
            is_builtin: false,
            sort_order: maxSort + 1,
          })
          .select('*')
          .single();
        if (!directRes.error && directRes.data) {
          await this.refresh();
          return mapRow(directRes.data as ExerciseRow);
        }
      }

      const fallback3 = await this.client.rpc('add_or_restore_exercise', {
        new_name: localizedName,
        new_category: input.category,
        new_body_group: bodyGroup,
      });

      if (!fallback3.error && fallback3.data) {
        await this.refresh();
        return mapRow(fallback3.data as ExerciseRow);
      }

      // Fallback to legacy 2-arg RPC signature if migration hasn't been applied yet
      if (fallback3.error?.code === 'PGRST202') {
        const legacyRpcRes = await this.client.rpc('add_or_restore_exercise', {
          new_name: localizedName,
          new_category: input.category,
        });
        if (!legacyRpcRes.error && legacyRpcRes.data) {
          await this.refresh();
          return mapRow(legacyRpcRes.data as ExerciseRow);
        }
        if (legacyRpcRes.error && legacyRpcRes.error.code !== 'PGRST202') {
          throw new Error(legacyRpcRes.error.message || 'Liikkeen lisääminen epäonnistui.');
        }
      } else if (fallback3.error) {
        throw new Error(fallback3.error.message || 'Liikkeen lisääminen epäonnistui.');
      }
    } else if (rpcRes.error) {
      throw new Error(rpcRes.error.message || 'Liikkeen lisääminen epäonnistui.');
    }

    const maxSort = this.snapshot.exercises.reduce((m, e) => Math.max(m, e.sortOrder), 0);

    const { data, error } = await this.client
      .from('exercises')
      .insert({
        name: localizedName,
        category: input.category,
        body_group: bodyGroup,
        ...(explicitPerSide !== undefined ? { is_per_side: explicitPerSide } : {}),
        is_builtin: false,
        sort_order: maxSort + 1,
      })
      .select('*')
      .single();

    if (error || !data) throw new Error(error?.message ?? 'Liikkeen lisääminen epäonnistui.');
    await this.refresh();
    return mapRow(data as ExerciseRow);
  }

  async renameExercise(
    targetExerciseId: string,
    newName: string,
    actingLifterId: string,
    newBodyGroup?: ExerciseGroup,
    newCategory?: ExerciseCategory,
    newIsPerSide?: boolean,
  ): Promise<Exercise> {
    const trimmed = newName.trim();
    if (!trimmed) throw new Error('Anna liikkeen nimi.');
    if (newBodyGroup !== undefined && !isValidExerciseGroup(newBodyGroup)) {
      throw new Error('Virheellinen liikeryhmä.');
    }
    if (newCategory !== undefined && !isValidExerciseCategory(newCategory)) {
      throw new Error('Virheellinen painotyyppi.');
    }

    const existing = this.snapshot.exercises.find((e) => e.id === targetExerciseId);
    const { error } = await this.client.rpc('admin_rename_exercise', {
      target_exercise_id: targetExerciseId,
      new_name: trimmed,
      acting_lifter_id: actingLifterId,
      new_body_group: newBodyGroup ?? null,
      new_category: newCategory ?? null,
      new_is_per_side: newIsPerSide ?? null,
    });

    if (error?.code === 'PGRST202') {
      const perSideChanged =
        newIsPerSide !== undefined && existing && isPerSideExercise(existing) !== newIsPerSide;
      if (perSideChanged) {
        throw new Error(
          'Per puoli -asetuksen muokkaus vaatii Supabase-migraation (20261207_exercise_is_per_side.sql).',
        );
      }

      const fallback5 = await this.client.rpc('admin_rename_exercise', {
        target_exercise_id: targetExerciseId,
        new_name: trimmed,
        acting_lifter_id: actingLifterId,
        new_body_group: newBodyGroup ?? null,
        new_category: newCategory ?? null,
      });

      if (fallback5.error?.code === 'PGRST202') {
        const categoryChanged =
          newCategory !== undefined && existing && existing.category !== newCategory;
        if (categoryChanged) {
          throw new Error(
            'Painotyypin muokkaus vaatii Supabase-migraation (20261207_exercise_is_per_side.sql).',
          );
        }

        const fallback4 = await this.client.rpc('admin_rename_exercise', {
          target_exercise_id: targetExerciseId,
          new_name: trimmed,
          acting_lifter_id: actingLifterId,
          new_body_group: newBodyGroup ?? null,
        });

        if (fallback4.error?.code === 'PGRST202') {
          const groupChanged =
            newBodyGroup !== undefined && existing && existing.bodyGroup !== newBodyGroup;
          if (groupChanged) {
            throw new Error(
              'Liikeryhmän muokkaus vaatii Supabase-migraation (20261207_exercise_is_per_side.sql).',
            );
          }
          const legacyRes = await this.client.rpc('admin_rename_exercise', {
            target_exercise_id: targetExerciseId,
            new_name: trimmed,
            acting_lifter_id: actingLifterId,
          });
          if (legacyRes.error) throw new Error(legacyRes.error.message);
        } else if (fallback4.error) {
          throw new Error(fallback4.error.message);
        }
      } else if (fallback5.error) {
        throw new Error(fallback5.error.message);
      }
    } else if (error) {
      throw new Error(error.message);
    }

    await this.refresh();
    const updated = this.snapshot.exercises.find((e) => e.id === targetExerciseId);
    if (!updated) throw new Error('Liikettä ei löytynyt.');
    return updated;
  }

  async deleteExercise(targetExerciseId: string, actingLifterId: string): Promise<void> {
    const { error } = await this.client.rpc('admin_delete_exercise', {
      target_exercise_id: targetExerciseId,
      acting_lifter_id: actingLifterId,
    });
    if (error) throw new Error(error.message);
    await this.refresh();
  }

  async verifyAdminPin(pin: string): Promise<boolean> {
    const { data, error } = await this.client.rpc('verify_admin_pin', { pin_input: pin.trim() });
    if (error) {
      return verifyAdminPinHash(pin);
    }
    return Boolean(data);
  }

  dispose(): void {
    if (this.refreshTimer) {
      clearTimeout(this.refreshTimer);
      this.refreshTimer = null;
    }
    if (this.channel) {
      void this.client.removeChannel(this.channel);
      this.channel = null;
    }
    this.listeners.clear();
  }
}

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatLocalDate, isSessionActiveAt } from '../lib/dates';
import { groupWorkoutSets } from '../lib/exerciseGrouping';
import {
  EXERCISE_CATEGORY_OPTIONS,
  findDefaultSessionExercise,
  formatHeroPhrase,
  isBodyweightModeCategory,
  isInclineDumbbellBenchExercise,
  isPerSideExercise,
  pickRandomHeroPhraseTemplate,
  sortExercisesAlphabetically,
} from '../lib/finnish';
import {
  formatSetLoad,
  formatWeightNumber,
  getLastLoggedSetForLifterExercise,
  getPreviousWorkoutSetsForLifterExercise,
} from '../lib/metrics';
import {
  getRepsSliderStops,
  getWeightSliderStopsForExercise,
  mapWeightStopToSetPayload,
  resolveInitialRepsIndex,
  resolveInitialWeightIndex,
} from '../lib/sliderOptions';
import type {
  ExerciseCategory,
  ExerciseGroup,
  PullupMode,
  ReactionEmoji,
  WorkoutSet,
} from '../types/models';
import { ExerciseGroupPicker } from './ExerciseGroupPicker';
import { GroupedExerciseSelector } from './GroupedExerciseSelector';
import { LifterAvatar } from './LifterAvatar';
import { LiveWorkoutsSection } from './LiveWorkoutsSection';
import { ReactionBar } from './ReactionBar';
import { VerticalDiscreteSlider } from './VerticalDiscreteSlider';
import { WorkoutIntro } from './WorkoutIntro';
import { WorkoutSetRow } from './WorkoutSetRow';

export function SessionTab() {
  const {
    store,
    snapshot,
    mainUser,
    activeSessionForMainUser,
    otherActiveSessions,
    sessionDraft,
    setSessionDraft,
  } = useApp();

  const [showNewSessionPicker, setShowNewSessionPicker] = useState(false);
  const [selectedParticipantIds, setSelectedParticipantIds] = useState<string[]>([]);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [heroTemplate, setHeroTemplate] = useState<string>(() => pickRandomHeroPhraseTemplate());
  const [formError, setFormError] = useState<string | null>(null);
  const [addedToastText, setAddedToastText] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Quick "+ Exercise" inline sheet
  const [showQuickAddExercise, setShowQuickAddExercise] = useState(false);
  const [newExerciseName, setNewExerciseName] = useState('');
  const [newExerciseCategory, setNewExerciseCategory] = useState<ExerciseCategory>('barbell');
  const [newExerciseBodyGroup, setNewExerciseBodyGroup] = useState<ExerciseGroup | ''>('');
  const [newExercisePerSide, setNewExercisePerSide] = useState(false);

  // Late-joiner "+ Lifter" picker
  const [showAddParticipant, setShowAddParticipant] = useState(false);

  // Editing an existing set
  const [editingSetId, setEditingSetId] = useState<string | null>(null);
  const [editPullupMode, setEditPullupMode] = useState<PullupMode>('bodyweight');
  const [editWeightInput, setEditWeightInput] = useState<string>('0');
  const [editRepsInput, setEditRepsInput] = useState<string>('8');

  // Collapsible exercise groups in active session feed
  const [expandedExerciseIds, setExpandedExerciseIds] = useState<Set<string>>(() => {
    if (!activeSessionForMainUser) return new Set();
    const setsForActive = snapshot.sets.filter((s) => s.sessionId === activeSessionForMainUser.id);
    const latest = setsForActive[setsForActive.length - 1];
    return latest ? new Set([latest.exerciseId]) : new Set();
  });
  const trackedSessionIdRef = useRef<string | null>(activeSessionForMainUser?.id ?? null);
  const seenSetIdsRef = useRef<Set<string>>(
    new Set(
      activeSessionForMainUser
        ? snapshot.sets.filter((s) => s.sessionId === activeSessionForMainUser.id).map((s) => s.id)
        : [],
    ),
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const todayStr = formatLocalDate();

  // Lifters currently busy in any active session
  const busyLifterIds = useMemo(() => {
    const now = new Date();
    const set = new Set<string>();
    for (const s of snapshot.sessions) {
      if (isSessionActiveAt(s, now)) {
        for (const pid of s.participantIds) {
          set.add(pid);
        }
      }
    }
    return set;
  }, [snapshot.sessions]);

  // Rotate variating Finnish hero phrase when switching main user or returning to idle view
  useEffect(() => {
    if (!activeSessionForMainUser && mainUser?.id) {
      setHeroTemplate((prev) => pickRandomHeroPhraseTemplate(prev));
    }
  }, [mainUser?.id, activeSessionForMainUser?.id]);

  const hasDraftForActiveSession = Boolean(
    activeSessionForMainUser && sessionDraft.sessionId === activeSessionForMainUser.id,
  );

  // Resolve active logging lifter synchronously so first render never flashes empty selection
  const effectiveLifterId = useMemo(() => {
    if (!activeSessionForMainUser) {
      return mainUser?.id ?? '';
    }
    if (
      hasDraftForActiveSession &&
      sessionDraft.lifterId &&
      activeSessionForMainUser.participantIds.includes(sessionDraft.lifterId)
    ) {
      return sessionDraft.lifterId;
    }
    if (mainUser && activeSessionForMainUser.participantIds.includes(mainUser.id)) {
      return mainUser.id;
    }
    return activeSessionForMainUser.participantIds[0] ?? '';
  }, [activeSessionForMainUser, hasDraftForActiveSession, mainUser, sessionDraft.lifterId]);

  const sortedExercises = useMemo(
    () => sortExercisesAlphabetically(snapshot.exercises),
    [snapshot.exercises],
  );

  const defaultSessionExercise = useMemo(
    () => findDefaultSessionExercise(sortedExercises),
    [sortedExercises],
  );

  const selectedBodyGroup: ExerciseGroup = useMemo(() => {
    if (hasDraftForActiveSession) {
      if (sessionDraft.bodyGroup) {
        return sessionDraft.bodyGroup;
      }
      if (sessionDraft.exerciseId) {
        const found = sortedExercises.find((e) => e.id === sessionDraft.exerciseId);
        if (found) return found.bodyGroup;
      }
    }
    return defaultSessionExercise?.bodyGroup ?? 'upper';
  }, [
    hasDraftForActiveSession,
    sessionDraft.bodyGroup,
    sessionDraft.exerciseId,
    sortedExercises,
    defaultSessionExercise,
  ]);

  const exercisesInSelectedGroup = useMemo(
    () => sortedExercises.filter((e) => e.bodyGroup === selectedBodyGroup),
    [sortedExercises, selectedBodyGroup],
  );

  const selectedExercise = useMemo(() => {
    if (exercisesInSelectedGroup.length === 0) return undefined;
    if (hasDraftForActiveSession && sessionDraft.exerciseId) {
      const found = exercisesInSelectedGroup.find((e) => e.id === sessionDraft.exerciseId);
      if (found) return found;
    }
    return findDefaultSessionExercise(exercisesInSelectedGroup);
  }, [exercisesInSelectedGroup, hasDraftForActiveSession, sessionDraft.exerciseId]);

  const repsStops = useMemo(() => getRepsSliderStops(), []);

  const weightStops = useMemo(
    () => (selectedExercise ? getWeightSliderStopsForExercise(selectedExercise) : []),
    [selectedExercise],
  );

  const lastSetForSelection = useMemo(() => {
    if (!effectiveLifterId || !selectedExercise) return undefined;
    return getLastLoggedSetForLifterExercise(
      snapshot.sets,
      effectiveLifterId,
      selectedExercise.id,
      snapshot.exercises,
      snapshot.sessions,
    );
  }, [snapshot.sets, snapshot.exercises, snapshot.sessions, effectiveLifterId, selectedExercise]);

  const defaultRepsIndex = useMemo(
    () => (selectedExercise ? resolveInitialRepsIndex(selectedExercise, lastSetForSelection) : 7),
    [selectedExercise, lastSetForSelection],
  );

  const defaultWeightIndex = useMemo(
    () =>
      selectedExercise
        ? resolveInitialWeightIndex(selectedExercise, weightStops, lastSetForSelection)
        : 0,
    [selectedExercise, weightStops, lastSetForSelection],
  );

  const currentDraftKey =
    activeSessionForMainUser && selectedExercise && effectiveLifterId
      ? `${activeSessionForMainUser.id}:${effectiveLifterId}:${selectedExercise.id}`
      : '';

  const isDraftInitializedForCurrent =
    Boolean(currentDraftKey) && sessionDraft.initializedKey === currentDraftKey;

  const repsIndex = isDraftInitializedForCurrent ? sessionDraft.repsIndex : defaultRepsIndex;
  const weightIndex = isDraftInitializedForCurrent ? sessionDraft.weightIndex : defaultWeightIndex;
  const safeRepStop = repsStops[Math.max(0, Math.min(repsStops.length - 1, repsIndex))];
  const safeWeightStop = weightStops[Math.max(0, Math.min(weightStops.length - 1, weightIndex))];

  // Keep AppContext sessionDraft synced across tab switches while defaulting from last set on exercise/lifter change
  useEffect(() => {
    if (!currentDraftKey || !selectedExercise || !effectiveLifterId) return;
    const targetSessionId = activeSessionForMainUser?.id ?? null;

    if (sessionDraft.initializedKey !== currentDraftKey) {
      setSessionDraft({
        sessionId: targetSessionId,
        lifterId: effectiveLifterId,
        bodyGroup: selectedExercise.bodyGroup,
        exerciseId: selectedExercise.id,
        repsIndex: defaultRepsIndex,
        weightIndex: defaultWeightIndex,
        initializedKey: currentDraftKey,
        customized: false,
      });
      return;
    }

    if (
      !sessionDraft.customized &&
      (sessionDraft.repsIndex !== defaultRepsIndex ||
        sessionDraft.weightIndex !== defaultWeightIndex)
    ) {
      setSessionDraft((prev) => ({
        ...prev,
        repsIndex: defaultRepsIndex,
        weightIndex: defaultWeightIndex,
      }));
    }
  }, [
    currentDraftKey,
    activeSessionForMainUser?.id,
    effectiveLifterId,
    selectedExercise,
    defaultRepsIndex,
    defaultWeightIndex,
    sessionDraft.initializedKey,
    sessionDraft.customized,
    sessionDraft.repsIndex,
    sessionDraft.weightIndex,
    setSessionDraft,
  ]);

  const sessionSets = useMemo(
    () =>
      activeSessionForMainUser
        ? snapshot.sets.filter((s) => s.sessionId === activeSessionForMainUser.id)
        : [],
    [activeSessionForMainUser, snapshot.sets],
  );

  // Auto-collapse previous exercise groups into dropdowns whenever a set for the next exercise is marked
  useEffect(() => {
    if (!activeSessionForMainUser) {
      trackedSessionIdRef.current = null;
      seenSetIdsRef.current = new Set();
      setExpandedExerciseIds(new Set());
      return;
    }

    if (trackedSessionIdRef.current !== activeSessionForMainUser.id) {
      trackedSessionIdRef.current = activeSessionForMainUser.id;
      seenSetIdsRef.current = new Set(sessionSets.map((s) => s.id));
      const latestExId =
        sessionSets.length > 0 ? sessionSets[sessionSets.length - 1].exerciseId : null;
      setExpandedExerciseIds(latestExId ? new Set([latestExId]) : new Set());
      return;
    }

    const newSets = sessionSets.filter((s) => !seenSetIdsRef.current.has(s.id));
    seenSetIdsRef.current = new Set(sessionSets.map((s) => s.id));
    if (newSets.length > 0) {
      const newestExerciseId = newSets[newSets.length - 1].exerciseId;
      setExpandedExerciseIds(new Set([newestExerciseId]));
    }
  }, [activeSessionForMainUser, sessionSets]);

  const toggleExerciseGroup = (exerciseId: string) => {
    setExpandedExerciseIds((prev) => {
      const next = new Set(prev);
      if (next.has(exerciseId)) {
        next.delete(exerciseId);
      } else {
        next.add(exerciseId);
      }
      return next;
    });
  };

  const handleSelectLifter = (lifterId: string) => {
    if (!activeSessionForMainUser) return;
    setSessionDraft((prev) => ({
      ...prev,
      sessionId: activeSessionForMainUser.id,
      lifterId,
      customized: false,
    }));
  };

  const handleSelectBodyGroup = (group: ExerciseGroup) => {
    if (!activeSessionForMainUser) return;
    const groupExercises = sortedExercises.filter((e) => e.bodyGroup === group);
    const nextExercise = findDefaultSessionExercise(groupExercises);
    setSessionDraft((prev) => ({
      ...prev,
      sessionId: activeSessionForMainUser.id,
      bodyGroup: group,
      exerciseId: nextExercise?.id ?? '',
      customized: false,
    }));
  };

  const handleSelectExercise = (exerciseId: string) => {
    if (!activeSessionForMainUser) return;
    const found = sortedExercises.find((e) => e.id === exerciseId);
    setSessionDraft((prev) => ({
      ...prev,
      sessionId: activeSessionForMainUser.id,
      bodyGroup: found?.bodyGroup ?? prev.bodyGroup,
      exerciseId,
      customized: false,
    }));
  };

  const handleSelectRepsIndex = (nextRepsIndex: number) => {
    setSessionDraft({
      sessionId: activeSessionForMainUser?.id ?? null,
      lifterId: effectiveLifterId,
      bodyGroup: selectedBodyGroup,
      exerciseId: selectedExercise?.id ?? '',
      repsIndex: nextRepsIndex,
      weightIndex,
      initializedKey: currentDraftKey,
      customized: true,
    });
  };

  const handleSelectWeightIndex = (nextWeightIndex: number) => {
    setSessionDraft({
      sessionId: activeSessionForMainUser?.id ?? null,
      lifterId: effectiveLifterId,
      bodyGroup: selectedBodyGroup,
      exerciseId: selectedExercise?.id ?? '',
      repsIndex,
      weightIndex: nextWeightIndex,
      initializedKey: currentDraftKey,
      customized: true,
    });
  };

  const openNewSessionFlow = () => {
    if (!mainUser) return;
    setSelectedParticipantIds([mainUser.id]);
    setSessionError(null);
    setShowNewSessionPicker(true);
  };

  const toggleParticipantCandidate = (lifterId: string) => {
    setSelectedParticipantIds((prev) =>
      prev.includes(lifterId) ? prev.filter((id) => id !== lifterId) : [...prev, lifterId],
    );
  };

  const handleStartSession = async () => {
    if (!mainUser) return;
    setSessionError(null);
    try {
      await store.createSession({
        createdBy: mainUser.id,
        participantIds: selectedParticipantIds,
      });
      setShowNewSessionPicker(false);
    } catch (err) {
      setSessionError(err instanceof Error ? err.message : 'Treenin aloitus epäonnistui.');
    }
  };

  const handleEndSession = async () => {
    if (!activeSessionForMainUser) return;
    setFormError(null);
    try {
      await store.endSession(activeSessionForMainUser.id);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Treenin lopetus epäonnistui.');
    }
  };

  const handleAddSet = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeSessionForMainUser || !selectedExercise || !effectiveLifterId) return;
    setFormError(null);

    if (!safeRepStop || !safeWeightStop) return;

    const parsedReps = typeof safeRepStop.rawValue === 'number' ? safeRepStop.rawValue : 1;
    const { pullupMode, weightKg } = mapWeightStopToSetPayload(selectedExercise, safeWeightStop);

    try {
      const created = await store.addSet({
        sessionId: activeSessionForMainUser.id,
        lifterId: effectiveLifterId,
        exerciseId: selectedExercise.id,
        pullupMode,
        weightKg,
        reps: parsedReps,
        loggedBy: mainUser?.id ?? effectiveLifterId,
      });

      setExpandedExerciseIds(new Set([created.exerciseId]));

      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(15);
        }
      } catch {
        // Ignore unsupported vibration environments
      }

      const targetName = lifterMap.get(effectiveLifterId)?.name ?? '';
      const loadSummary = `${formatSetLoad(created, selectedExercise)} × ${created.reps}`;
      setAddedToastText(
        targetName
          ? `Sarja lisätty! ${targetName} · ${loadSummary}`
          : `Sarja lisätty! ${loadSummary}`,
      );
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = setTimeout(() => {
        setAddedToastText(null);
        toastTimerRef.current = null;
      }, 1000);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Sarjan kirjaaminen epäonnistui.');
    }
  };

  const handleQuickCreateExercise = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!newExerciseBodyGroup) {
      setFormError('Valitse liikkeen ryhmä (Yläkroppa, Alakroppa tai Keskikroppa).');
      return;
    }
    try {
      const created = await store.addExercise({
        name: newExerciseName,
        category: newExerciseCategory,
        bodyGroup: newExerciseBodyGroup,
        isPerSide: newExercisePerSide ? true : undefined,
      });
      if (activeSessionForMainUser) {
        setSessionDraft((prev) => ({
          ...prev,
          sessionId: activeSessionForMainUser.id,
          bodyGroup: created.bodyGroup,
          exerciseId: created.id,
          customized: false,
        }));
      }
      setNewExerciseName('');
      setNewExerciseBodyGroup('');
      setNewExercisePerSide(false);
      setShowQuickAddExercise(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Liikkeen lisääminen epäonnistui.');
    }
  };

  const beginEditSet = (setItem: WorkoutSet) => {
    setEditingSetId(setItem.id);
    setEditPullupMode(setItem.pullupMode ?? 'bodyweight');
    setEditWeightInput(setItem.weightKg !== null ? formatWeightNumber(setItem.weightKg) : '0');
    setEditRepsInput(String(setItem.reps));
  };

  const saveEditSet = async (setItem: WorkoutSet) => {
    const ex = snapshot.exercises.find((e) => e.id === setItem.exerciseId);
    if (!ex) return;
    setFormError(null);
    const isBwMode = isBodyweightModeCategory(ex.category);
    const needsWeight = isBwMode ? editPullupMode === 'weighted' : true;
    try {
      await store.updateSet(setItem.id, {
        pullupMode: isBwMode ? editPullupMode : null,
        weightKg: needsWeight ? Number(editWeightInput) : null,
        reps: Number(editRepsInput),
      });
      setEditingSetId(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Sarjan päivitys epäonnistui.');
    }
  };

  const lifterMap = useMemo(
    () => new Map(snapshot.lifters.map((l) => [l.id, l])),
    [snapshot.lifters],
  );

  const previousByLifter = useMemo(() => {
    if (!activeSessionForMainUser || !selectedExercise) return null;
    return new Map(
      activeSessionForMainUser.participantIds.map(
        (lifterId) =>
          [
            lifterId,
            getPreviousWorkoutSetsForLifterExercise({
              sessions: snapshot.sessions,
              sets: snapshot.sets,
              lifterId,
              exerciseId: selectedExercise.id,
              excludeSessionId: activeSessionForMainUser.id,
              exercises: snapshot.exercises,
            }),
          ] as const,
      ),
    );
  }, [
    activeSessionForMainUser,
    selectedExercise,
    snapshot.sessions,
    snapshot.sets,
    snapshot.exercises,
  ]);
  const previousWorkoutSets = previousByLifter?.get(effectiveLifterId);

  const exerciseMap = useMemo(
    () => new Map(snapshot.exercises.map((e) => [e.id, e])),
    [snapshot.exercises],
  );

  if (!mainUser) {
    return null;
  }

  const handleToggleReaction = (
    sessionId: string,
    exerciseId: string | null,
    emoji: ReactionEmoji,
  ) =>
    store.toggleReaction({
      sessionId,
      exerciseId,
      lifterId: mainUser.id,
      emoji,
    });

  // =========================================================================
  // IDLE STATE: Main User is not in an active session -> Show "New Session"
  // =========================================================================
  if (!activeSessionForMainUser) {
    return (
      <div className="space-y-4">
        {!showNewSessionPicker ? (
          <WorkoutIntro
            date={todayStr}
            greeting={formatHeroPhrase(heroTemplate, mainUser.name)}
            compact={otherActiveSessions.length > 0}
            onStart={openNewSessionFlow}
          />
        ) : (
          <section className="pt-2">
            <div className="mb-4">
              <p className="bb-label mb-2">Uusi treeni · {todayStr}</p>
              <h2 className="text-display font-bold">Valitse treenaajat</h2>
              <p className="mt-2 text-sm text-secondary">
                Vain valitut treenaajat voivat kirjata ja muokata sarjoja tässä treenissä.
              </p>
            </div>

            <div className="space-y-2">
              {snapshot.lifters.map((lifter) => {
                const isBusy = busyLifterIds.has(lifter.id);
                const isChecked = selectedParticipantIds.includes(lifter.id);

                return (
                  <button
                    key={lifter.id}
                    type="button"
                    disabled={isBusy}
                    aria-pressed={isChecked}
                    onClick={() => toggleParticipantCandidate(lifter.id)}
                    className={`flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition-colors ${
                      isChecked ? 'bb-pill-active' : 'border border-subtle bg-surface'
                    } disabled:opacity-60`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <LifterAvatar lifter={lifter} size="size-10" />
                      <div>
                        <span className="text-base font-bold">{lifter.name}</span>
                        {lifter.id === mainUser.id && <span className="ml-2 text-xs">(Sinä)</span>}
                        {isBusy && (
                          <div className="text-xs text-muted">
                            Toisessa käynnissä olevassa treenissä
                          </div>
                        )}
                      </div>
                    </div>

                    <span
                      className={`grid size-6 shrink-0 place-items-center rounded-full ${
                        isChecked
                          ? 'bg-[var(--accent)] text-[var(--accent-on-fill)]'
                          : 'border border-muted'
                      }`}
                    >
                      {isChecked && <Check aria-hidden="true" className="size-4" strokeWidth={3} />}
                    </span>
                  </button>
                );
              })}
            </div>

            {sessionError && (
              <p
                role="alert"
                className="mt-3 rounded-xl px-3 py-2 text-xs font-bold"
                style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
              >
                {sessionError}
              </p>
            )}

            <div className="mt-6 flex gap-2">
              <button
                type="button"
                onClick={() => setShowNewSessionPicker(false)}
                className="bb-pill-idle flex-1 rounded-2xl py-4 text-sm font-bold"
              >
                Peruuta
              </button>
              <button
                type="button"
                disabled={selectedParticipantIds.length === 0}
                onClick={handleStartSession}
                className="bb-btn-primary flex-[2] py-4 text-base"
              >
                Aloita treeni ({selectedParticipantIds.length})
              </button>
            </div>
          </section>
        )}

        <LiveWorkoutsSection
          sessions={otherActiveSessions}
          sets={snapshot.sets}
          reactions={snapshot.reactions}
          lifterMap={lifterMap}
          exerciseMap={exerciseMap}
          currentLifterId={mainUser.id}
          onToggleReaction={handleToggleReaction}
          defaultExpanded={true}
        />
      </div>
    );
  }

  // =========================================================================
  // ACTIVE SESSION STATE: Main User is a participant in activeSessionForMainUser
  // =========================================================================
  const sessionParticipants = activeSessionForMainUser.participantIds
    .map((id) => lifterMap.get(id))
    .filter((l): l is NonNullable<typeof l> => Boolean(l));

  const availableLateJoiners = snapshot.lifters.filter(
    (l) => !activeSessionForMainUser.participantIds.includes(l.id) && !busyLifterIds.has(l.id),
  );

  const exerciseGroups = groupWorkoutSets(sessionSets, activeSessionForMainUser.participantIds);
  const hasPartners = sessionParticipants.length > 1;

  return (
    <div className={`bb-session flex flex-col gap-4 ${hasPartners ? 'bb-partners' : ''}`}>
      {addedToastText && (
        <div
          role="status"
          aria-live="polite"
          data-testid="set-added-toast"
          className="bb-toast pointer-events-none fixed inset-x-4 z-40 mx-auto flex w-fit max-w-xs items-center justify-center gap-2 rounded-full px-4 py-3 text-sm font-bold"
        >
          <CheckCircle2 className="size-5 shrink-0 text-highlight" aria-hidden="true" />
          <span className="truncate">{addedToastText}</span>
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <div className="tabular-nums">
          <h2 className="text-base font-bold tracking-tight">
            Treeni {activeSessionForMainUser.sessionDate}
          </h2>
          <p className="text-xs text-muted">
            {sessionSets.length} {sessionSets.length === 1 ? 'sarja' : 'sarjaa'} · Tallentuu klo
            23.59
          </p>
        </div>
        <button
          type="button"
          onClick={handleEndSession}
          className="bb-btn-end-session flex shrink-0 items-center gap-2 rounded-xl px-3 text-xs font-bold"
        >
          <CheckCircle2 className="hidden size-4 min-[360px]:block" aria-hidden="true" />
          <span>Lopeta treeni</span>
        </button>
      </div>

      <section className="bb-lifter-switcher flex flex-col gap-3">
        <div
          className="bb-lifter-row flex items-center gap-2"
          role="group"
          aria-label="Kenelle kirjataan"
        >
          {sessionParticipants.map((lifter) => {
            const selected = lifter.id === effectiveLifterId;
            return (
              <button
                key={lifter.id}
                type="button"
                aria-pressed={selected}
                onClick={() => handleSelectLifter(lifter.id)}
                className={`flex max-w-full flex-auto items-center justify-center gap-2 rounded-xl px-2 py-2 text-sm font-bold transition-colors ${
                  selected ? 'bb-pill-active' : 'bb-pill-idle'
                }`}
              >
                {sessionParticipants.length <= 2 && <LifterAvatar lifter={lifter} size="size-6" />}
                <span className="truncate">{lifter.name}</span>
                <Check
                  className={`size-4 shrink-0 ${selected ? '' : 'invisible'}`}
                  strokeWidth={3}
                  aria-hidden="true"
                />
              </button>
            );
          })}
          {availableLateJoiners.length > 0 && (
            <button
              type="button"
              onClick={() => setShowAddParticipant((v) => !v)}
              aria-expanded={showAddParticipant}
              aria-label="Lisää treenaaja"
              title="Lisää treenaaja"
              className="flex shrink-0 items-center justify-center gap-2 rounded-xl border border-subtle px-3 text-xs font-bold text-secondary active:bg-elevated"
            >
              {showAddParticipant ? <X className="size-4" /> : <UserPlus className="size-4" />}
              {sessionParticipants.length === 1 && <span>Lisää treenaaja</span>}
            </button>
          )}
        </div>

        {showAddParticipant && availableLateJoiners.length > 0 && (
          <div className="bb-widget bb-late-join flex flex-wrap items-center gap-2 p-3">
            <span className="w-full text-sm font-bold">Lisää treenaaja</span>
            {availableLateJoiners.map((lifter) => (
              <button
                key={lifter.id}
                type="button"
                onClick={async () => {
                  try {
                    await store.addParticipantToSession(activeSessionForMainUser.id, lifter.id);
                    setShowAddParticipant(false);
                  } catch (err) {
                    setFormError(
                      err instanceof Error ? err.message : 'Treenaajan lisääminen epäonnistui.',
                    );
                  }
                }}
                className="bb-pill-idle rounded-xl px-3 text-sm font-bold"
              >
                + {lifter.name}
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3" aria-label="Kirjaa sarja">
        <div className="space-y-2">
          <ExerciseGroupPicker
            ariaLabel="Liikeryhmä"
            value={selectedBodyGroup}
            onSelect={handleSelectBodyGroup}
          />
          <div className="flex items-center gap-2">
            <GroupedExerciseSelector
              id="session-exercise-select"
              ariaLabel="Liike"
              exercises={exercisesInSelectedGroup}
              selectedExerciseId={selectedExercise?.id ?? ''}
              onSelect={handleSelectExercise}
            />
            <button
              type="button"
              onClick={() => {
                setShowQuickAddExercise((v) => !v);
                setNewExerciseBodyGroup('');
                setNewExercisePerSide(false);
              }}
              aria-expanded={showQuickAddExercise}
              className="shrink-0 rounded-xl px-2 text-sm font-bold text-highlight active:bg-tint"
            >
              {showQuickAddExercise ? 'Peruuta' : '+ Uusi liike'}
            </button>
          </div>
        </div>

        {showQuickAddExercise && (
          <form className="bb-widget space-y-3 p-4" onSubmit={handleQuickCreateExercise}>
            <h3 className="text-base font-bold">Lisää uusi liike</h3>
            <div className="flex flex-col gap-2">
              <input
                type="text"
                value={newExerciseName}
                onChange={(e) => setNewExerciseName(e.target.value)}
                placeholder="esim. Pystypunnerrus"
                aria-label="Uuden liikkeen nimi"
                className="bb-input flex-1 px-3 py-2 text-sm"
              />
              <select
                value={newExerciseCategory}
                onChange={(e) => setNewExerciseCategory(e.target.value as ExerciseCategory)}
                aria-label="Uuden liikkeen tyyppi"
                className="bb-input px-3 py-2 text-sm"
              >
                {EXERCISE_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <span className="mb-2 block text-sm text-secondary">Mihin ryhmään liike kuuluu?</span>
              <ExerciseGroupPicker
                ariaLabel="Uuden liikkeen ryhmä"
                value={newExerciseBodyGroup}
                onSelect={setNewExerciseBodyGroup}
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                Toistot per puoli
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={newExercisePerSide}
                aria-label="Uuden liikkeen per puoli"
                onClick={() => setNewExercisePerSide((v) => !v)}
                className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
                  newExercisePerSide ? 'bb-pill-active' : 'bb-pill-idle'
                }`}
              >
                {newExercisePerSide ? 'Per puoli: Päällä' : 'Per puoli: Pois'}
              </button>
            </div>
            <button
              type="submit"
              disabled={!newExerciseName.trim() || !newExerciseBodyGroup}
              className="bb-btn-primary w-full py-3 text-sm"
            >
              Tallenna liike
            </button>
          </form>
        )}

        <form onSubmit={handleAddSet} className="bb-logger flex flex-col">
          {previousWorkoutSets && selectedExercise ? (
            <div
              data-testid="previous-exercise-sets"
              className="bb-previous-sets mb-3 space-y-1 border-l-2 border-subtle pl-3"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-muted">
                <span className="truncate">
                  Edellinen treeni · {lifterMap.get(effectiveLifterId)?.name ?? ''}
                </span>
                <span className="shrink-0 tabular-nums">{previousWorkoutSets.sessionDate}</span>
              </div>
              <div className="bb-previous-values flex flex-wrap gap-x-4 gap-y-1">
                {previousWorkoutSets.sets.map((prevSet) => (
                  <span key={prevSet.id} className="text-sm font-bold text-secondary tabular-nums">
                    {prevSet.reps} × {formatSetLoad(prevSet, selectedExercise)}
                  </span>
                ))}
              </div>
            </div>
          ) : hasPartners &&
            previousByLifter &&
            Array.from(previousByLifter.values()).some(Boolean) ? (
            <p className="bb-previous-sets mb-3 flex h-10 items-center border-l-2 border-subtle pl-3 text-xs text-muted">
              Ei aiempia sarjoja tälle liikkeelle
            </p>
          ) : null}

          <div
            className="bb-widget grid grid-cols-2 gap-3 p-3"
            role="group"
            aria-label="Toistojen ja painon säätimet"
          >
            <VerticalDiscreteSlider
              id="set-reps-slider"
              contextKey={currentDraftKey}
              label={
                selectedExercise && isPerSideExercise(selectedExercise)
                  ? 'Toistot / puoli'
                  : 'Toistot'
              }
              stops={repsStops}
              selectedIndex={repsIndex}
              onSelectIndex={handleSelectRepsIndex}
              stepUpLabel="Lisää toistoja"
              stepDownLabel="Vähennä toistoja"
              trackTestId="reps-slider-track"
            />

            <VerticalDiscreteSlider
              id="set-weight-slider"
              contextKey={currentDraftKey}
              label={
                selectedExercise?.category === 'smith'
                  ? 'Paino (Tanko = 0 kg)'
                  : selectedExercise?.category === 'cable_crossover'
                    ? 'Paino (/ puoli)'
                    : selectedExercise &&
                        (selectedExercise.category === 'dumbbell' ||
                          (selectedExercise.category !== 'dumbbell_single' &&
                            isInclineDumbbellBenchExercise(selectedExercise)))
                      ? 'Paino (x2)'
                      : 'Paino'
              }
              stops={weightStops}
              selectedIndex={weightIndex}
              onSelectIndex={handleSelectWeightIndex}
              stepUpLabel="Lisää painoa"
              stepDownLabel="Vähennä painoa"
              trackTestId="weight-slider-track"
            />
          </div>

          <div className="bb-logger-footer">
            {formError && (
              <p
                role="alert"
                className="mb-2 rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-sm text-danger"
              >
                {formError}
              </p>
            )}
            <button
              type="submit"
              disabled={!selectedExercise || !safeWeightStop}
              className="bb-btn-primary flex w-full items-center gap-2 px-3 py-3 text-left text-sm min-[360px]:px-4 min-[360px]:py-4 min-[360px]:text-base"
            >
              <Plus
                className="hidden size-5 shrink-0 min-[360px]:block"
                strokeWidth={2.5}
                aria-hidden="true"
              />
              <span className="min-w-0">
                Lisää sarja ({lifterMap.get(effectiveLifterId)?.name ?? 'Treenaaja'})
              </span>
              {safeRepStop && safeWeightStop && (
                <span className="ml-auto shrink-0 border-l border-current/25 pl-2 text-xs tabular-nums min-[360px]:pl-3 min-[360px]:text-sm">
                  {safeRepStop.primaryLabel} × {safeWeightStop.primaryLabel}
                </span>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* Live Session Feed */}
      <section className="bb-widget p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-base font-bold">Treenin sarjat</h3>
          <span className="text-xs text-muted">Reaaliaikainen</span>
        </div>

        <div className="mb-3">
          <ReactionBar
            sessionId={activeSessionForMainUser.id}
            reactions={snapshot.reactions}
            lifterMap={lifterMap}
            currentLifterId={mainUser.id}
            targetLabel={`treeni ${activeSessionForMainUser.sessionDate}`}
            onToggle={(emoji) => handleToggleReaction(activeSessionForMainUser.id, null, emoji)}
          />
        </div>

        {exerciseGroups.length === 0 ? (
          <div className="flex flex-col items-center px-4 py-6 text-center">
            <Dumbbell className="mb-2 size-6 text-muted" aria-hidden="true" />
            <p className="text-sm font-bold">Ei vielä kirjattuja sarjoja</p>
            <p className="mt-1 text-sm text-muted">
              Lisää ensimmäinen sarja yllä. Treenikaverisi näkevät sen heti.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-subtle">
            {exerciseGroups.map((group) => {
              const ex = exerciseMap.get(group.exerciseId);
              const perLifterCounter = new Map<string, number>();
              const isGroupExpanded = expandedExerciseIds.has(group.exerciseId);

              return (
                <div
                  key={group.exerciseId}
                  data-testid={`session-exercise-group-${group.exerciseId}`}
                  className="py-1"
                >
                  <h4 aria-label={ex?.name ?? 'Liike'}>
                    <button
                      type="button"
                      aria-expanded={isGroupExpanded}
                      onClick={() => toggleExerciseGroup(group.exerciseId)}
                      className="flex w-full items-center justify-between gap-2 text-left transition hover:opacity-95"
                    >
                      <span className="text-sm font-bold">{ex?.name ?? 'Liike'}</span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span className="text-xs text-muted tabular-nums">
                          {group.sets.length} {group.sets.length === 1 ? 'sarja' : 'sarjaa'}
                        </span>
                        <span style={{ color: 'var(--accent-text)' }}>
                          {isGroupExpanded ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </span>
                      </span>
                    </button>
                  </h4>

                  {isGroupExpanded && (
                    <div className="divide-y divide-subtle">
                      <div className="pb-2">
                        <ReactionBar
                          sessionId={activeSessionForMainUser.id}
                          exerciseId={group.exerciseId}
                          reactions={snapshot.reactions}
                          lifterMap={lifterMap}
                          currentLifterId={mainUser.id}
                          targetLabel={`${ex?.name ?? 'Liike'} (${activeSessionForMainUser.sessionDate})`}
                          compact
                          onToggle={(emoji) =>
                            handleToggleReaction(activeSessionForMainUser.id, group.exerciseId, emoji)
                          }
                        />
                      </div>
                      {group.sets.map((s) => {
                        const setNum = (perLifterCounter.get(s.lifterId) ?? 0) + 1;
                        perLifterCounter.set(s.lifterId, setNum);
                        const lifter = lifterMap.get(s.lifterId);
                        const logger = s.loggedBy ? lifterMap.get(s.loggedBy) : undefined;
                        const isEditing = editingSetId === s.id;

                        if (isEditing && ex) {
                          const isBwMode = isBodyweightModeCategory(ex.category);
                          const editNeedsWeight = isBwMode ? editPullupMode === 'weighted' : true;

                          return (
                            <div key={s.id} className="space-y-3 py-3">
                              {isBwMode && (
                                <div className="bb-segments">
                                  {(
                                    [
                                      { id: 'assisted', label: 'Kuminauha' },
                                      { id: 'bodyweight', label: 'Kehonpaino' },
                                      { id: 'weighted', label: '+kg' },
                                    ] as const
                                  ).map((m) => (
                                    <button
                                      key={m.id}
                                      type="button"
                                      onClick={() => setEditPullupMode(m.id)}
                                      aria-pressed={editPullupMode === m.id}
                                    >
                                      {m.label}
                                    </button>
                                  ))}
                                </div>
                              )}
                              <div className="flex items-end gap-2 text-xs font-bold text-secondary">
                                {editNeedsWeight && (
                                  <label className="min-w-0 flex-1">
                                    Paino (kg)
                                    <input
                                      type="number"
                                      min="0"
                                      step="0.25"
                                      aria-label="Muokkaa painoa (kg)"
                                      value={editWeightInput}
                                      onChange={(e) => setEditWeightInput(e.target.value)}
                                      className="bb-input mt-1 w-full px-3 py-2"
                                    />
                                  </label>
                                )}
                                <label className="min-w-0 flex-1">
                                  Toistot
                                  <input
                                    type="number"
                                    min="1"
                                    max="20"
                                    aria-label="Muokkaa toistoja"
                                    value={editRepsInput}
                                    onChange={(e) => setEditRepsInput(e.target.value)}
                                    className="bb-input mt-1 w-full px-3 py-2"
                                  />
                                </label>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() => saveEditSet(s)}
                                  aria-label="Tallenna sarjan muutokset"
                                  className="bb-btn-primary px-3 py-2 text-xs"
                                >
                                  Tallenna
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingSetId(null)}
                                  aria-label="Peruuta sarjan muokkaus"
                                  className="bb-pill-idle rounded-lg px-2 py-2 text-xs"
                                >
                                  Peruuta
                                </button>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <WorkoutSetRow
                            key={s.id}
                            set={s}
                            number={setNum}
                            lifter={lifter}
                            logger={logger}
                            exercise={ex}
                          >
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => beginEditSet(s)}
                                aria-label={`Muokkaa treenaajan ${lifter?.name ?? ''} sarjaa ${setNum}`}
                                className="bb-icon-button"
                              >
                                <Pencil className="size-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void store.deleteSet(s.id)}
                                aria-label={`Poista treenaajan ${lifter?.name ?? ''} sarja ${setNum}`}
                                className="bb-icon-button"
                              >
                                <Trash2 className="size-4 text-danger" />
                              </button>
                            </div>
                          </WorkoutSetRow>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <LiveWorkoutsSection
        sessions={otherActiveSessions}
        sets={snapshot.sets}
        reactions={snapshot.reactions}
        lifterMap={lifterMap}
        exerciseMap={exerciseMap}
        currentLifterId={mainUser.id}
        onToggleReaction={handleToggleReaction}
        defaultExpanded={false}
      />
    </div>
  );
}

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Dumbbell,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatLocalDate, isSessionActiveAt } from '../lib/dates';
import {
  EXERCISE_CATEGORY_OPTIONS,
  EXERCISE_GROUP_OPTIONS,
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
  WorkoutSet,
} from '../types/models';
import { GroupedExerciseSelector } from './GroupedExerciseSelector';
import { LiveWorkoutsSection } from './LiveWorkoutsSection';
import { VerticalDiscreteSlider } from './VerticalDiscreteSlider';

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
    const setsForActive = snapshot.sets.filter(
      (s) => s.sessionId === activeSessionForMainUser.id,
    );
    const latest = setsForActive[setsForActive.length - 1];
    return latest ? new Set([latest.exerciseId]) : new Set();
  });
  const trackedSessionIdRef = useRef<string | null>(activeSessionForMainUser?.id ?? null);
  const seenSetIdsRef = useRef<Set<string>>(
    new Set(
      activeSessionForMainUser
        ? snapshot.sets
            .filter((s) => s.sessionId === activeSessionForMainUser.id)
            .map((s) => s.id)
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

    const safeRepStop = repsStops[Math.max(0, Math.min(repsStops.length - 1, repsIndex))];
    const safeWeightStop =
      weightStops[Math.max(0, Math.min(weightStops.length - 1, weightIndex))];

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

  const previousWorkoutSets = useMemo(() => {
    if (!activeSessionForMainUser || !selectedExercise || !effectiveLifterId) return null;
    return getPreviousWorkoutSetsForLifterExercise({
      sessions: snapshot.sessions,
      sets: snapshot.sets,
      lifterId: effectiveLifterId,
      exerciseId: selectedExercise.id,
      excludeSessionId: activeSessionForMainUser.id,
      exercises: snapshot.exercises,
    });
  }, [
    activeSessionForMainUser,
    selectedExercise,
    effectiveLifterId,
    snapshot.sessions,
    snapshot.sets,
    snapshot.exercises,
  ]);

  const exerciseMap = useMemo(
    () => new Map(snapshot.exercises.map((e) => [e.id, e])),
    [snapshot.exercises],
  );

  if (!mainUser) {
    return null;
  }

  // =========================================================================
  // IDLE STATE: Main User is not in an active session -> Show "New Session"
  // =========================================================================
  if (!activeSessionForMainUser) {
    return (
      <div className="space-y-4">
        <section className="bb-widget p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-text)' }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {todayStr}
              </span>
              <h2
                data-testid="idle-hero-greeting"
                className="mt-2.5 text-xl font-extrabold"
              >
                {formatHeroPhrase(heroTemplate, mainUser.name)}
              </h2>
              <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
                Aloita treeni yksin tai valitse päivän treenikaverit. Vain valitut treenaajat
                voivat muokata treeniä ja kirjata siihen sarjoja.
              </p>
            </div>
          </div>

          {!showNewSessionPicker ? (
            <div className="mt-5 space-y-3">
              <button
                type="button"
                onClick={openNewSessionFlow}
                className="bb-btn-primary flex w-full items-center justify-center gap-2 py-3.5 text-base shadow-sm"
              >
                <Plus className="h-5 w-5" />
                <span>Uusi treeni</span>
              </button>

              <div
                className="flex items-center text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                <span className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  Tallentuu automaattisesti klo 23.59, jos treeniä ei lopeteta
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-5 border-t pt-4" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-extrabold">
                    Valitse treenaajat ({todayStr})
                  </h3>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Kaikki valitut näkevät treenin ja voivat kirjata sarjoja reaaliajassa.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewSessionPicker(false)}
                  aria-label="Sulje uuden treenin valinta"
                  className="rounded-lg p-1"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X className="h-4 w-4" />
                </button>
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
                      className={`flex w-full items-center justify-between rounded-xl px-3.5 py-3 text-left transition ${
                        isChecked ? 'bb-pill-active' : 'bb-pill-idle'
                      } ${isBusy ? 'cursor-not-allowed opacity-55' : ''}`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold text-white"
                          style={{ backgroundColor: lifter.avatarColor }}
                        >
                          {lifter.name.slice(0, 1).toUpperCase()}
                        </span>
                        <div>
                          <span className="text-sm font-bold">{lifter.name}</span>
                          {lifter.id === mainUser.id && (
                            <span className="ml-1.5 text-[11px] opacity-80">(Sinä)</span>
                          )}
                          {isBusy && (
                            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              Toisessa käynnissä olevassa treenissä
                            </div>
                          )}
                        </div>
                      </div>

                      <div
                        className="flex h-5 w-5 items-center justify-center rounded-md border"
                        style={{
                          borderColor: isChecked ? 'var(--accent)' : 'var(--border-subtle)',
                          backgroundColor: isChecked ? 'var(--accent)' : 'transparent',
                          color: isChecked ? 'var(--accent-on-fill)' : 'transparent',
                        }}
                      >
                        <Check className="h-3.5 w-3.5" />
                      </div>
                    </button>
                  );
                })}
              </div>

              {sessionError && (
                <p
                  role="alert"
                  className="mt-3 rounded-xl px-3 py-2 text-xs font-semibold"
                  style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                >
                  {sessionError}
                </p>
              )}

              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewSessionPicker(false)}
                  className="bb-pill-idle flex-1 rounded-xl py-2.5 text-sm font-semibold"
                >
                  Peruuta
                </button>
                <button
                  type="button"
                  disabled={selectedParticipantIds.length === 0}
                  onClick={handleStartSession}
                  className="bb-btn-primary flex-[2] py-2.5 text-sm"
                >
                  Aloita treeni ({selectedParticipantIds.length})
                </button>
              </div>
            </div>
          )}
        </section>

        <LiveWorkoutsSection
          sessions={otherActiveSessions}
          sets={snapshot.sets}
          lifterMap={lifterMap}
          exerciseMap={exerciseMap}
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

  // Group sets by exercise in chronological order of first appearance
  const exerciseGroups: { exerciseId: string; sets: WorkoutSet[] }[] = [];
  for (const s of sessionSets) {
    let group = exerciseGroups.find((g) => g.exerciseId === s.exerciseId);
    if (!group) {
      group = { exerciseId: s.exerciseId, sets: [] };
      exerciseGroups.push(group);
    }
    group.sets.push(s);
  }

  return (
    <div className="space-y-4">
      {addedToastText && (
        <div
          role="status"
          aria-live="polite"
          data-testid="set-added-toast"
          className="pointer-events-none fixed top-20 right-4 left-4 z-40 mx-auto flex max-w-xs items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-extrabold shadow-lg"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '2px solid var(--accent)',
            color: 'var(--accent-text)',
            boxShadow: 'var(--accent-glow)',
          }}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span className="truncate">{addedToastText}</span>
        </div>
      )}

      {/* Active Session Banner */}
      <section className="bb-widget p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: 'var(--accent)' }}
              />
              <h2 className="text-lg font-extrabold tracking-tight">
                Treeni {activeSessionForMainUser.sessionDate}
              </h2>
            </div>
            <p className="mt-0.5 flex items-center gap-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <Clock className="h-3 w-3" />
              <span>Tallentuu autom. klo 23.59</span>
              <span>·</span>
              <span>
                {sessionSets.length} {sessionSets.length === 1 ? 'sarja kirjattu' : 'sarjaa kirjattu'}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={handleEndSession}
            className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition active:scale-95"
            style={{
              backgroundColor: 'var(--danger-soft)',
              color: 'var(--danger)',
              border: '1px solid var(--danger)',
            }}
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>Lopeta treeni</span>
          </button>
        </div>

        {/* Participant Chips + Late Joiner */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 flex items-center gap-1 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            <Users className="h-3.5 w-3.5" />
            Mukana:
          </span>
          {sessionParticipants.map((p) => (
            <span
              key={p.id}
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: p.avatarColor }}
              />
              {p.name}
            </span>
          ))}

          {availableLateJoiners.length > 0 && (
            <button
              type="button"
              onClick={() => setShowAddParticipant((v) => !v)}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-text)',
              }}
            >
              <UserPlus className="h-3 w-3" />
              <span>Lisää treenaaja</span>
            </button>
          )}
        </div>

        {showAddParticipant && availableLateJoiners.length > 0 && (
          <div className="bb-subcard mt-3 flex flex-wrap items-center gap-2 p-2.5">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              Liity käynnissä olevaan treeniin:
            </span>
            {availableLateJoiners.map((lifter) => (
              <button
                key={lifter.id}
                type="button"
                onClick={async () => {
                  try {
                    await store.addParticipantToSession(activeSessionForMainUser.id, lifter.id);
                    setShowAddParticipant(false);
                  } catch (err) {
                    setFormError(err instanceof Error ? err.message : 'Treenaajan lisääminen epäonnistui.');
                  }
                }}
                className="bb-pill-active rounded-full px-3 py-1 text-xs font-bold"
              >
                + {lifter.name}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Quick Set Logger Widget */}
      <section className="bb-widget p-4">
        <form onSubmit={handleAddSet} className="space-y-4">
          {/* 1-Tap Lifter Switcher */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Kenelle kirjataan
              </span>
              {effectiveLifterId !== mainUser.id && (
                <span className="text-[11px] font-semibold" style={{ color: 'var(--accent-text)' }}>
                  Kirjataan kaverille
                </span>
              )}
            </div>
            <div
              className={`grid gap-2 ${
                sessionParticipants.length === 3 ? 'grid-cols-3' : 'grid-cols-2'
              }`}
            >
              {sessionParticipants.map((p) => {
                const isSelected = p.id === effectiveLifterId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleSelectLifter(p.id)}
                    className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold transition ${
                      isSelected ? 'bb-pill-active' : 'bb-pill-idle'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-extrabold text-white"
                      style={{ backgroundColor: p.avatarColor }}
                    >
                      {p.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="truncate">{p.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Exercise Picker (2-step: Body Group -> Exercise) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="session-exercise-select"
                className="text-xs font-bold uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                Liike
              </label>
              <button
                type="button"
                onClick={() => {
                  setShowQuickAddExercise((v) => !v);
                  setNewExerciseBodyGroup('');
                  setNewExercisePerSide(false);
                }}
                className="text-xs font-bold"
                style={{ color: 'var(--accent-text)' }}
              >
                {showQuickAddExercise ? 'Peruuta' : '+ Uusi liike'}
              </button>
            </div>

            <div
              className="grid grid-cols-3 gap-1.5"
              role="group"
              aria-label="Liikeryhmä"
            >
              {EXERCISE_GROUP_OPTIONS.map((group) => {
                const isSelected = selectedBodyGroup === group.id;
                return (
                  <button
                    key={group.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleSelectBodyGroup(group.id)}
                    className={`rounded-xl py-2 text-xs font-bold transition ${
                      isSelected ? 'bb-pill-active' : 'bb-pill-idle'
                    }`}
                  >
                    {group.label}
                  </button>
                );
              })}
            </div>

            <GroupedExerciseSelector
              id="session-exercise-select"
              ariaLabel="Liike"
              exercises={exercisesInSelectedGroup}
              selectedExerciseId={selectedExercise?.id ?? ''}
              onSelect={handleSelectExercise}
            />
          </div>

          {/* Quick Inline Add Exercise */}
          {showQuickAddExercise && (
            <div className="bb-subcard space-y-2.5 p-3">
              <div className="text-xs font-bold">Lisää uusi liike</div>
              <div className="flex flex-col gap-2 sm:flex-row">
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
                <span
                  className="mb-1.5 block text-xs font-bold"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Mihin ryhmään liike kuuluu?
                </span>
                <div
                  className="grid grid-cols-3 gap-1.5"
                  role="group"
                  aria-label="Uuden liikkeen ryhmä"
                >
                  {EXERCISE_GROUP_OPTIONS.map((group) => {
                    const active = newExerciseBodyGroup === group.id;
                    return (
                      <button
                        key={group.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setNewExerciseBodyGroup(group.id)}
                        className={`rounded-xl py-2 text-xs font-bold transition ${
                          active ? 'bb-pill-active' : 'bb-pill-idle'
                        }`}
                      >
                        {group.label}
                      </button>
                    );
                  })}
                </div>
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
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    newExercisePerSide ? 'bb-pill-active' : 'bb-pill-idle'
                  }`}
                >
                  {newExercisePerSide ? 'Per puoli: Päällä' : 'Per puoli: Pois'}
                </button>
              </div>
              <button
                type="button"
                disabled={!newExerciseName.trim() || !newExerciseBodyGroup}
                onClick={handleQuickCreateExercise}
                className="bb-btn-primary w-full py-2 text-xs"
              >
                Tallenna liike
              </button>
            </div>
          )}

          {/* Previous workout sets for selected lifter & exercise */}
          {previousWorkoutSets && selectedExercise && (
            <div
              data-testid="previous-exercise-sets"
              className="bb-subcard space-y-1.5 px-3 py-2.5"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                <span style={{ color: 'var(--text-secondary)' }}>
                  Edellinen treeni · {lifterMap.get(effectiveLifterId)?.name ?? ''}
                </span>
                <span style={{ color: 'var(--text-muted)' }}>
                  {previousWorkoutSets.sessionDate}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {previousWorkoutSets.sets.map((prevSet) => (
                  <span
                    key={prevSet.id}
                    className="rounded-lg px-2 py-0.5 text-xs font-bold tabular-nums"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {prevSet.reps} × {formatSetLoad(prevSet, selectedExercise)}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Side-by-Side Scrollable Vertical Wheel Sliders: Left = Reps, Right = Weight */}
          <div className="grid grid-cols-2 gap-3" role="group" aria-label="Toistojen ja painon säätimet">
            <VerticalDiscreteSlider
              id="set-reps-slider"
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
              label={
                selectedExercise?.category === 'smith'
                  ? 'Paino (Tanko = 0 kg)'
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

          {formError && (
            <p
              role="alert"
              className="rounded-xl px-3 py-2 text-xs font-semibold"
              style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
            >
              {formError}
            </p>
          )}

          <button
            type="submit"
            disabled={!selectedExercise}
            className="bb-btn-primary flex w-full items-center justify-center gap-2 py-3.5 text-sm"
          >
            <Plus className="h-4 w-4" />
            <span>
              Lisää sarja ({lifterMap.get(effectiveLifterId)?.name ?? 'Treenaaja'})
            </span>
          </button>
        </form>
      </section>

      {/* Live Session Feed */}
      <section className="bb-widget p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-extrabold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            Treenin sarjat
          </h3>
          <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Reaaliaikainen
          </span>
        </div>

        {exerciseGroups.length === 0 ? (
          <div className="bb-subcard flex flex-col items-center py-8 text-center">
            <Dumbbell className="mb-2 h-6 w-6" style={{ color: 'var(--text-muted)' }} />
            <p className="text-sm font-semibold">Ei vielä kirjattuja sarjoja</p>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
              Lisää ensimmäinen sarja yllä — kaikki treenissä mukana olevat näkevät sen heti.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {exerciseGroups.map((group) => {
              const ex = exerciseMap.get(group.exerciseId);
              const perLifterCounter = new Map<string, number>();
              const isGroupExpanded = expandedExerciseIds.has(group.exerciseId);

              return (
                <div
                  key={group.exerciseId}
                  data-testid={`session-exercise-group-${group.exerciseId}`}
                  className="bb-subcard p-3"
                >
                  <button
                    type="button"
                    aria-expanded={isGroupExpanded}
                    onClick={() => toggleExerciseGroup(group.exerciseId)}
                    className="flex w-full items-center justify-between gap-2 text-left transition hover:opacity-95"
                  >
                    <h4 className="text-sm font-extrabold">{ex?.name ?? 'Liike'}</h4>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        className="rounded-full px-2 py-0.5 text-[11px] font-bold"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          color: 'var(--text-muted)',
                        }}
                      >
                        {group.sets.length} {group.sets.length === 1 ? 'sarja' : 'sarjaa'}
                      </span>
                      <span style={{ color: 'var(--accent-text)' }}>
                        {isGroupExpanded ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </span>
                    </div>
                  </button>

                  {isGroupExpanded && (
                    <div
                      className="mt-2.5 space-y-2 border-t pt-2.5"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                    {group.sets.map((s) => {
                      const setNum = (perLifterCounter.get(s.lifterId) ?? 0) + 1;
                      perLifterCounter.set(s.lifterId, setNum);
                      const lifter = lifterMap.get(s.lifterId);
                      const logger = s.loggedBy ? lifterMap.get(s.loggedBy) : undefined;
                      const isEditing = editingSetId === s.id;

                      if (isEditing && ex) {
                        const isBwMode = isBodyweightModeCategory(ex.category);
                        const editNeedsWeight = isBwMode
                          ? editPullupMode === 'weighted'
                          : true;

                        return (
                          <div
                            key={s.id}
                            className="rounded-xl border p-2.5 space-y-2"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--accent-border)',
                            }}
                          >
                            {isBwMode && (
                              <div className="grid grid-cols-3 gap-1.5">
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
                                    className={`rounded-lg py-1 text-[11px] font-bold ${
                                      editPullupMode === m.id ? 'bb-pill-active' : 'bb-pill-idle'
                                    }`}
                                  >
                                    {m.label}
                                  </button>
                                ))}
                              </div>
                            )}
                            <div className="flex items-center gap-2">
                              {editNeedsWeight && (
                                <input
                                  type="number"
                                  min="0"
                                  step="0.5"
                                  aria-label="Muokkaa painoa (kg)"
                                  value={editWeightInput}
                                  onChange={(e) => setEditWeightInput(e.target.value)}
                                  className="bb-input w-24 px-2.5 py-1.5 text-xs font-bold"
                                />
                              )}
                              <input
                                type="number"
                                min="1"
                                max="20"
                                aria-label="Muokkaa toistoja"
                                value={editRepsInput}
                                onChange={(e) => setEditRepsInput(e.target.value)}
                                className="bb-input w-20 px-2.5 py-1.5 text-xs font-bold"
                              />
                              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                                toistoa
                              </span>
                              <div className="ml-auto flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => saveEditSet(s)}
                                  aria-label="Tallenna sarjan muutokset"
                                  className="bb-btn-primary px-2.5 py-1.5 text-xs"
                                >
                                  Tallenna
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingSetId(null)}
                                  aria-label="Peruuta sarjan muokkaus"
                                  className="bb-pill-idle rounded-lg px-2 py-1.5 text-xs"
                                >
                                  Peruuta
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={s.id}
                          className="flex items-center justify-between gap-2 rounded-xl px-3 py-2"
                          style={{ backgroundColor: 'var(--bg-surface)' }}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold text-white"
                              style={{ backgroundColor: lifter?.avatarColor ?? '#64748b' }}
                            >
                              {lifter?.name.slice(0, 1).toUpperCase() ?? '?'}
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                <span className="font-bold">{lifter?.name ?? 'Tuntematon'}</span>
                                <span style={{ color: 'var(--text-muted)' }}>Sarja #{setNum}</span>
                                {logger && logger.id !== s.lifterId && (
                                  <span
                                    className="text-[10px]"
                                    style={{ color: 'var(--text-muted)' }}
                                  >
                                    (kirjasi {logger.name})
                                  </span>
                                )}
                              </div>
                              <div className="text-sm font-extrabold" style={{ color: 'var(--accent-text)' }}>
                                {formatSetLoad(s, ex)} × {s.reps} {s.reps === 1 ? 'toisto' : 'toistoa'}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => beginEditSet(s)}
                              aria-label={`Muokkaa treenaajan ${lifter?.name ?? ''} sarjaa ${setNum}`}
                              className="rounded-lg p-1.5 transition hover:opacity-80"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void store.deleteSet(s.id)}
                              aria-label={`Poista treenaajan ${lifter?.name ?? ''} sarja ${setNum}`}
                              className="rounded-lg p-1.5 transition hover:opacity-80"
                              style={{ color: 'var(--danger)' }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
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
        lifterMap={lifterMap}
        exerciseMap={exerciseMap}
        defaultExpanded={false}
      />
    </div>
  );
}

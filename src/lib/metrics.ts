import type {
  Exercise,
  PullupMode,
  WorkoutSession,
  WorkoutSet,
} from '../types/models';
import { isBodyweightModeCategory, localizeExerciseName } from './finnish';

export interface NormalizedSetFields {
  pullupMode: PullupMode | null;
  weightKg: number | null;
  reps: number;
}

export function normalizeAndValidateSet(
  exercise: Exercise,
  raw: { pullupMode?: PullupMode | null; weightKg?: number | null; reps: number },
): NormalizedSetFields {
  const reps = Math.round(Number(raw.reps));
  if (!Number.isFinite(reps) || reps < 1 || reps > 20) {
    throw new Error('Toistojen määrän on oltava välillä 1–20.');
  }

  if (isBodyweightModeCategory(exercise.category)) {
    const mode: PullupMode = raw.pullupMode ?? 'bodyweight';
    if (mode !== 'assisted' && mode !== 'bodyweight' && mode !== 'weighted') {
      throw new Error('Virheellinen kehonpainoliikkeen tapa.');
    }
    if (mode === 'assisted' || mode === 'bodyweight') {
      if (raw.weightKg !== undefined && raw.weightKg !== null && Number(raw.weightKg) < 0) {
        throw new Error('Kehonpainoliikkeessä ei käytetä negatiivisia painoja. Valitse sen sijaan Kuminauha.');
      }
      return { pullupMode: mode, weightKg: null, reps };
    }
    const weight = Number(raw.weightKg ?? 0);
    if (!Number.isFinite(weight) || weight < 0) {
      throw new Error('Lisäpainon on oltava vähintään 0 kg (ei negatiivisia painoja).');
    }
    return {
      pullupMode: 'weighted',
      weightKg: Math.round(weight * 100) / 100,
      reps,
    };
  }

  const weight = Number(raw.weightKg ?? 0);
  if (!Number.isFinite(weight) || weight < 0) {
    throw new Error('Painon on oltava vähintään 0 kg.');
  }

  return {
    pullupMode: null,
    weightKg: Math.round(weight * 100) / 100,
    reps,
  };
}

export function formatWeightNumber(kg: number): string {
  return Number.isInteger(kg) ? String(kg) : kg.toFixed(2).replace(/\.?0+$/, '');
}

export function formatSetLoad(set: WorkoutSet, exercise?: Exercise): string {
  if ((exercise && isBodyweightModeCategory(exercise.category)) || set.pullupMode) {
    const mode = set.pullupMode ?? 'bodyweight';
    if (mode === 'assisted') return 'Kuminauha';
    if (mode === 'bodyweight') return 'Kehonpaino';
    const kg = set.weightKg ?? 0;
    return `+${formatWeightNumber(kg)} kg`;
  }

  if (set.weightKg === null) {
    return 'Kehonpaino';
  }

  const unitSuffix = exercise?.category === 'dumbbell' ? 'kg / kp' : 'kg';
  return `${formatWeightNumber(set.weightKg)} ${unitSuffix}`;
}

export function formatSetSummary(set: WorkoutSet, exercise?: Exercise): string {
  return `${formatSetLoad(set, exercise)} × ${set.reps}`;
}

export function estimateOneRepMax(weightKg: number, reps: number): number {
  if (weightKg <= 0) return 0;
  if (reps <= 1) return Math.round(weightKg * 10) / 10;
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

export function getLastLoggedSetForLifterExercise(
  sets: WorkoutSet[],
  lifterId: string,
  exerciseId: string,
  exercises?: Exercise[],
  sessions?: WorkoutSession[],
): WorkoutSet | undefined {
  const deletedSessionIds = sessions
    ? new Set(sessions.filter((s) => Boolean(s.deletedAt)).map((s) => s.id))
    : null;

  let matchingExerciseIds: Set<string> | null = null;
  if (exercises && exercises.length > 0) {
    const target = exercises.find((e) => e.id === exerciseId);
    if (target) {
      const targetName = localizeExerciseName(target.name).toLowerCase();
      matchingExerciseIds = new Set(
        exercises
          .filter(
            (e) =>
              e.id === exerciseId ||
              localizeExerciseName(e.name).toLowerCase() === targetName,
          )
          .map((e) => e.id),
      );
    }
  }

  let latest: WorkoutSet | undefined;
  let latestTime = -Infinity;
  for (const s of sets) {
    if (s.lifterId !== lifterId) continue;
    if (deletedSessionIds?.has(s.sessionId)) continue;
    const matchesExercise = matchingExerciseIds
      ? matchingExerciseIds.has(s.exerciseId)
      : s.exerciseId === exerciseId;
    if (!matchesExercise) continue;

    const parsed = Date.parse(s.createdAt);
    const t = Number.isNaN(parsed) ? 0 : parsed;
    if (t >= latestTime) {
      latestTime = t;
      latest = s;
    }
  }
  return latest;
}

export interface PreviousWorkoutSetsForExercise {
  sessionId: string;
  sessionDate: string;
  sets: WorkoutSet[];
}

export function getPreviousWorkoutSetsForLifterExercise(params: {
  sessions: WorkoutSession[];
  sets: WorkoutSet[];
  lifterId: string;
  exerciseId: string;
  excludeSessionId?: string;
  exercises?: Exercise[];
}): PreviousWorkoutSetsForExercise | null {
  const { sessions, sets, lifterId, exerciseId, excludeSessionId, exercises } = params;
  if (!lifterId || !exerciseId) return null;

  const eligibleSessions = new Map<string, WorkoutSession>();
  for (const s of sessions) {
    if (s.deletedAt) continue;
    if (excludeSessionId && s.id === excludeSessionId) continue;
    eligibleSessions.set(s.id, s);
  }

  let matchingExerciseIds: Set<string> | null = null;
  if (exercises && exercises.length > 0) {
    const target = exercises.find((e) => e.id === exerciseId);
    if (target) {
      const targetName = localizeExerciseName(target.name).toLowerCase();
      matchingExerciseIds = new Set(
        exercises
          .filter(
            (e) =>
              e.id === exerciseId ||
              localizeExerciseName(e.name).toLowerCase() === targetName,
          )
          .map((e) => e.id),
      );
    }
  }

  const setsBySession = new Map<string, WorkoutSet[]>();
  for (const st of sets) {
    if (st.lifterId !== lifterId) continue;
    if (!eligibleSessions.has(st.sessionId)) continue;
    const matchesExercise = matchingExerciseIds
      ? matchingExerciseIds.has(st.exerciseId)
      : st.exerciseId === exerciseId;
    if (!matchesExercise) continue;

    const list = setsBySession.get(st.sessionId);
    if (list) list.push(st);
    else setsBySession.set(st.sessionId, [st]);
  }

  if (setsBySession.size === 0) return null;

  let bestSession: WorkoutSession | null = null;
  for (const sessionId of setsBySession.keys()) {
    const candidate = eligibleSessions.get(sessionId)!;
    if (!bestSession) {
      bestSession = candidate;
      continue;
    }
    const dateCmp = candidate.sessionDate.localeCompare(bestSession.sessionDate);
    if (dateCmp > 0) {
      bestSession = candidate;
    } else if (dateCmp === 0) {
      const candStart = Date.parse(candidate.startedAt) || 0;
      const bestStart = Date.parse(bestSession.startedAt) || 0;
      if (candStart >= bestStart) {
        bestSession = candidate;
      }
    }
  }

  if (!bestSession) return null;

  const sessionSets = [...(setsBySession.get(bestSession.id) ?? [])].sort((a, b) => {
    const ta = Date.parse(a.createdAt) || 0;
    const tb = Date.parse(b.createdAt) || 0;
    return ta - tb;
  });

  return {
    sessionId: bestSession.id,
    sessionDate: bestSession.sessionDate,
    sets: sessionSets,
  };
}

export type WeightedProgressMetric = 'topWeight' | 'e1rm';

export type ProgressTimeRange = '1m' | '3m' | 'all';

export interface ProgressionPoint {
  sessionDate: string;
  value: number;
  detailLabel: string;
  rawValue?: number;
  carriedFromDate?: string;
}

export interface LifterPersonalRecord {
  lifterId: string;
  bestValue: number;
  unit: string;
  bestSetLabel: string;
  sessionDate: string;
  totalSets: number;
}

export function parseLocalDateMs(dateStr: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    const parsed = Date.parse(dateStr);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).getTime();
}

function formatLocalDateYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCutoffDateForRange(
  timeRange: ProgressTimeRange,
  now: Date = new Date(),
): string | null {
  if (timeRange === 'all') return null;
  const days = timeRange === '1m' ? 30 : 90;
  const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days);
  return formatLocalDateYmd(cutoff);
}

export function computeProgressionByLifter(params: {
  sessions: WorkoutSession[];
  sets: WorkoutSet[];
  exercise: Exercise;
  lifterIds: string[];
  pullupMode?: PullupMode;
  weightedMetric?: WeightedProgressMetric;
  timeRange?: ProgressTimeRange;
  now?: Date;
}): {
  seriesByLifter: Record<string, ProgressionPoint[]>;
  prsByLifter: Record<string, LifterPersonalRecord | null>;
  yAxisUnit: string;
} {
  const {
    sessions,
    sets,
    exercise,
    lifterIds,
    pullupMode = 'bodyweight',
    weightedMetric = 'topWeight',
    timeRange = 'all',
    now = new Date(),
  } = params;

  const visibleSessions = sessions.filter((s) => !s.deletedAt);
  const sessionMap = new Map(visibleSessions.map((s) => [s.id, s]));
  const seriesByLifter: Record<string, ProgressionPoint[]> = {};
  const prsByLifter: Record<string, LifterPersonalRecord | null> = {};

  const isBwMode = isBodyweightModeCategory(exercise.category);
  let yAxisUnit = 'kg';
  if (isBwMode) {
    yAxisUnit = pullupMode === 'weighted' ? '+kg' : 'toistoa';
  }

  const isE1rmMode =
    weightedMetric === 'e1rm' &&
    (!isBwMode || pullupMode === 'weighted');

  const cutoffDate = getCutoffDateForRange(timeRange, now);

  for (const lifterId of lifterIds) {
    const matchingSets = sets.filter((s) => {
      if (s.lifterId !== lifterId || s.exerciseId !== exercise.id) return false;
      if (!sessionMap.has(s.sessionId)) return false;
      if (isBwMode) {
        return (s.pullupMode ?? 'bodyweight') === pullupMode;
      }
      return true;
    });

    const byDate = new Map<string, ProgressionPoint & { _reps: number }>();
    let bestPr: LifterPersonalRecord | null = null;
    let bestPrReps = -1;

    for (const s of matchingSets) {
      const session = sessionMap.get(s.sessionId)!;
      const date = session.sessionDate;

      let value = 0;
      let detailLabel = '';

      if (isBwMode) {
        if (pullupMode === 'assisted' || pullupMode === 'bodyweight') {
          value = s.reps;
          detailLabel = `${s.reps} ${s.reps === 1 ? 'toisto' : 'toistoa'}`;
        } else {
          const w = s.weightKg ?? 0;
          value = weightedMetric === 'e1rm' ? estimateOneRepMax(w, s.reps) : w;
          detailLabel = `+${formatWeightNumber(w)} kg × ${s.reps}`;
        }
      } else {
        const w = s.weightKg ?? 0;
        value = weightedMetric === 'e1rm' ? estimateOneRepMax(w, s.reps) : w;
        detailLabel = `${formatSetSummary(s, exercise)}`;
      }

      const existingForDate = byDate.get(date);
      if (
        !existingForDate ||
        value > existingForDate.value ||
        (value === existingForDate.value && s.reps > existingForDate._reps)
      ) {
        byDate.set(date, { sessionDate: date, value, detailLabel, _reps: s.reps });
      }

      const isBetterPr =
        !bestPr ||
        value > bestPr.bestValue ||
        (value === bestPr.bestValue && s.reps > bestPrReps) ||
        (value === bestPr.bestValue && s.reps === bestPrReps && date > bestPr.sessionDate);

      if (isBetterPr) {
        bestPr = {
          lifterId,
          bestValue: value,
          unit: yAxisUnit,
          bestSetLabel: detailLabel,
          sessionDate: date,
          totalSets: matchingSets.length,
        };
        bestPrReps = s.reps;
      } else if (bestPr) {
        bestPr.totalSets = matchingSets.length;
      }
    }

    const rawSortedPoints: ProgressionPoint[] = Array.from(byDate.values())
      .map(({ sessionDate, value, detailLabel }) => ({ sessionDate, value, detailLabel }))
      .sort((a, b) => a.sessionDate.localeCompare(b.sessionDate));

    let processedPoints: ProgressionPoint[];
    if (isE1rmMode) {
      let runningBest = -Infinity;
      let runningBestDate = '';
      processedPoints = rawSortedPoints.map((pt) => {
        if (pt.value >= runningBest) {
          runningBest = pt.value;
          runningBestDate = pt.sessionDate;
          return {
            ...pt,
            rawValue: pt.value,
          };
        }
        return {
          ...pt,
          value: runningBest,
          rawValue: pt.value,
          carriedFromDate: runningBestDate,
        };
      });
    } else {
      processedPoints = rawSortedPoints;
    }

    seriesByLifter[lifterId] = cutoffDate
      ? processedPoints.filter((pt) => pt.sessionDate >= cutoffDate)
      : processedPoints;
    prsByLifter[lifterId] = bestPr;
  }

  return { seriesByLifter, prsByLifter, yAxisUnit };
}

export type WorkoutDayFocus = 'none' | 'upper' | 'lower' | 'core' | 'full_body';

export interface HeatmapDay {
  date: string;
  dayOfMonth: number;
  month: number;
  setsCount: number;
  exerciseNames: string[];
  isFuture: boolean;
  isToday: boolean;
  focus: WorkoutDayFocus;
  bodyGroupCounts: {
    upper: number;
    lower: number;
    core: number;
  };
}

export interface HeatmapWeekRow {
  weekStart: string;
  isoWeek: number;
  days: HeatmapDay[];
}

export interface WeeklyBodyGroupSets {
  weekStart: string;
  label: string;
  upper: number;
  lower: number;
  core: number;
  total: number;
}

export interface ExerciseSparkline {
  exercise: Exercise;
  pullupMode?: PullupMode;
  unit: string;
  points: { sessionDate: string; value: number }[];
  latestValue: number;
  deltaValue: number;
  totalSets: number;
  lastSessionDate: string;
}

export interface LifterInsights {
  lifterId: string;
  totalSessions: number;
  sessionsLast30Days: number;
  totalSets: number;
  currentWeekStreak: number;
  heatmapWeeks: HeatmapWeekRow[];
  weeklyBodyGroupSets: WeeklyBodyGroupSets[];
  bodyGroupTotals: {
    upper: number;
    lower: number;
    core: number;
    total: number;
  };
  exerciseSparklines: ExerciseSparkline[];
}

export function classifyWorkoutDayFocus(params: {
  upper: number;
  lower: number;
  core: number;
  hasSession?: boolean;
}): WorkoutDayFocus {
  const { upper, lower, core, hasSession = false } = params;
  const total = upper + lower + core;
  if (total === 0) {
    return hasSession ? 'full_body' : 'none';
  }
  const upperShare = upper / total;
  const lowerShare = lower / total;
  const coreShare = core / total;

  if (upperShare > 0.75) return 'upper';
  if (lowerShare > 0.75) return 'lower';
  if (coreShare > 0.75) return 'core';
  if (upperShare > 0.3 && lowerShare > 0.3) return 'full_body';

  // Fallback for mixed sessions without >30% of both upper & lower (e.g. 60% upper + 40% core)
  if (upper > lower && upper > core) return 'upper';
  if (lower > upper && lower > core) return 'lower';
  if (core > upper && core > lower) return 'core';
  return 'full_body';
}

export function getMondayOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0 = Sun, 1 = Mon, ...
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function getIsoWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function formatDayMonthShort(date: Date): string {
  return `${date.getDate()}.${date.getMonth() + 1}.`;
}

export function computeLifterInsights(params: {
  sessions: WorkoutSession[];
  sets: WorkoutSet[];
  exercises: Exercise[];
  lifterId: string;
  now?: Date;
  heatmapWeekCount?: number;
  weeklyBarWeekCount?: number;
}): LifterInsights {
  const {
    sessions,
    sets,
    exercises,
    lifterId,
    now = new Date(),
    heatmapWeekCount = 4,
    weeklyBarWeekCount = 8,
  } = params;

  const visibleSessions = sessions.filter((s) => !s.deletedAt);
  const sessionMap = new Map(visibleSessions.map((s) => [s.id, s]));
  const exerciseMap = new Map(exercises.map((e) => [e.id, e]));

  const lifterSets = sets.filter(
    (s) => s.lifterId === lifterId && sessionMap.has(s.sessionId),
  );

  // Track active workout dates (either participated in session or logged sets)
  const activeDates = new Set<string>();
  for (const s of visibleSessions) {
    if (s.participantIds.includes(lifterId)) {
      activeDates.add(s.sessionDate);
    }
  }
  const setsByDate = new Map<string, WorkoutSet[]>();
  for (const s of lifterSets) {
    const session = sessionMap.get(s.sessionId)!;
    activeDates.add(session.sessionDate);
    const list = setsByDate.get(session.sessionDate);
    if (list) list.push(s);
    else setsByDate.set(session.sessionDate, [s]);
  }

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayStr = formatLocalDateYmd(today);
  const cutoff30 = formatLocalDateYmd(
    new Date(today.getFullYear(), today.getMonth(), today.getDate() - 30),
  );

  let sessionsLast30Days = 0;
  for (const d of activeDates) {
    if (d >= cutoff30 && d <= todayStr) sessionsLast30Days += 1;
  }

  // Weekly streak (ISO Monday–Sunday weeks with >= 1 workout)
  const activeWeekStarts = new Set<string>();
  for (const d of activeDates) {
    const dt = new Date(parseLocalDateMs(d));
    activeWeekStarts.add(formatLocalDateYmd(getMondayOfWeek(dt)));
  }

  const currentMonday = getMondayOfWeek(today);
  let currentWeekStreak = 0;
  const checkMonday = new Date(currentMonday);
  // If current week has no workout yet, check streak ending last week
  if (!activeWeekStarts.has(formatLocalDateYmd(checkMonday))) {
    checkMonday.setDate(checkMonday.getDate() - 7);
  }
  while (activeWeekStarts.has(formatLocalDateYmd(checkMonday))) {
    currentWeekStreak += 1;
    checkMonday.setDate(checkMonday.getDate() - 7);
  }

  // Consistency calendar: current week + previous (N - 1) weeks (rows = weeks, cols = Mon..Sun)
  const firstHeatmapMonday = new Date(currentMonday);
  firstHeatmapMonday.setDate(firstHeatmapMonday.getDate() - (heatmapWeekCount - 1) * 7);

  const heatmapWeeks: HeatmapWeekRow[] = [];
  for (let w = 0; w < heatmapWeekCount; w++) {
    const weekMonday = new Date(firstHeatmapMonday);
    weekMonday.setDate(firstHeatmapMonday.getDate() + w * 7);
    const weekDays: HeatmapDay[] = [];
    for (let d = 0; d < 7; d++) {
      const cellDate = new Date(weekMonday);
      cellDate.setDate(weekMonday.getDate() + d);
      const dateStr = formatLocalDateYmd(cellDate);
      const isFuture = dateStr > todayStr;
      const isToday = dateStr === todayStr;
      const daySets = setsByDate.get(dateStr) ?? [];
      const setsCount = daySets.length;
      const hasSession = activeDates.has(dateStr);

      const bodyGroupCounts = { upper: 0, lower: 0, core: 0 };
      const exerciseNameSet = new Set<string>();
      for (const st of daySets) {
        const ex = exerciseMap.get(st.exerciseId);
        if (ex) {
          bodyGroupCounts[ex.bodyGroup] += 1;
          exerciseNameSet.add(ex.name);
        }
      }

      const focus: WorkoutDayFocus = isFuture
        ? 'none'
        : classifyWorkoutDayFocus({
            ...bodyGroupCounts,
            hasSession,
          });

      weekDays.push({
        date: dateStr,
        dayOfMonth: cellDate.getDate(),
        month: cellDate.getMonth() + 1,
        setsCount,
        exerciseNames: Array.from(exerciseNameSet),
        isFuture,
        isToday,
        focus,
        bodyGroupCounts,
      });
    }
    heatmapWeeks.push({
      weekStart: formatLocalDateYmd(weekMonday),
      isoWeek: getIsoWeekNumber(weekMonday),
      days: weekDays,
    });
  }

  // Weekly sets by body group: last M weeks
  const firstBarMonday = new Date(currentMonday);
  firstBarMonday.setDate(firstBarMonday.getDate() - (weeklyBarWeekCount - 1) * 7);

  const weeklyBuckets = new Map<string, WeeklyBodyGroupSets>();
  const weeklyBodyGroupSets: WeeklyBodyGroupSets[] = [];
  for (let w = 0; w < weeklyBarWeekCount; w++) {
    const mon = new Date(firstBarMonday);
    mon.setDate(firstBarMonday.getDate() + w * 7);
    const weekStart = formatLocalDateYmd(mon);
    const bucket: WeeklyBodyGroupSets = {
      weekStart,
      label: formatDayMonthShort(mon),
      upper: 0,
      lower: 0,
      core: 0,
      total: 0,
    };
    weeklyBuckets.set(weekStart, bucket);
    weeklyBodyGroupSets.push(bucket);
  }

  const bodyGroupTotals = { upper: 0, lower: 0, core: 0, total: 0 };

  for (const st of lifterSets) {
    const session = sessionMap.get(st.sessionId)!;
    const ex = exerciseMap.get(st.exerciseId);
    if (!ex) continue;
    const weekStart = formatLocalDateYmd(
      getMondayOfWeek(new Date(parseLocalDateMs(session.sessionDate))),
    );
    const bucket = weeklyBuckets.get(weekStart);
    if (!bucket) continue;
    bucket[ex.bodyGroup] += 1;
    bucket.total += 1;
    bodyGroupTotals[ex.bodyGroup] += 1;
    bodyGroupTotals.total += 1;
  }

  // Exercise sparklines for exercises the lifter has logged
  const setsByExercise = new Map<string, WorkoutSet[]>();
  for (const st of lifterSets) {
    if (!exerciseMap.has(st.exerciseId)) continue;
    const list = setsByExercise.get(st.exerciseId);
    if (list) list.push(st);
    else setsByExercise.set(st.exerciseId, [st]);
  }

  const exerciseSparklines: ExerciseSparkline[] = [];
  for (const [exerciseId, exSets] of setsByExercise.entries()) {
    const ex = exerciseMap.get(exerciseId)!;
    if (ex.deletedAt) continue;

    let chosenPullupMode: PullupMode | undefined;
    const isBwMode = isBodyweightModeCategory(ex.category);
    if (isBwMode) {
      const counts: Record<PullupMode, number> = { assisted: 0, bodyweight: 0, weighted: 0 };
      for (const s of exSets) {
        counts[s.pullupMode ?? 'bodyweight'] += 1;
      }
      // Pick most-used bodyweight mode (tie-break: weighted > bodyweight > assisted)
      chosenPullupMode = (['weighted', 'bodyweight', 'assisted'] as const).reduce((best, mode) =>
        counts[mode] > counts[best] ? mode : best,
      );
    }

    const useE1rm = !isBwMode || chosenPullupMode === 'weighted';

    const prog = computeProgressionByLifter({
      sessions: visibleSessions,
      sets: exSets,
      exercise: ex,
      lifterIds: [lifterId],
      pullupMode: chosenPullupMode,
      weightedMetric: useE1rm ? 'e1rm' : 'topWeight',
      timeRange: 'all',
      now,
    });

    const pts = prog.seriesByLifter[lifterId] ?? [];
    if (pts.length === 0) continue;

    const firstVal = pts[0].value;
    const latestVal = pts[pts.length - 1].value;
    const deltaValue = Math.round((latestVal - firstVal) * 10) / 10;

    exerciseSparklines.push({
      exercise: ex,
      pullupMode: chosenPullupMode,
      unit: prog.yAxisUnit,
      points: pts.map((p) => ({ sessionDate: p.sessionDate, value: p.value })),
      latestValue: latestVal,
      deltaValue,
      totalSets: exSets.length,
      lastSessionDate: pts[pts.length - 1].sessionDate,
    });
  }

  exerciseSparklines.sort(
    (a, b) =>
      b.totalSets - a.totalSets ||
      b.lastSessionDate.localeCompare(a.lastSessionDate) ||
      a.exercise.name.localeCompare(b.exercise.name, 'fi'),
  );

  return {
    lifterId,
    totalSessions: activeDates.size,
    sessionsLast30Days,
    totalSets: lifterSets.length,
    currentWeekStreak,
    heatmapWeeks,
    weeklyBodyGroupSets,
    bodyGroupTotals,
    exerciseSparklines,
  };
}

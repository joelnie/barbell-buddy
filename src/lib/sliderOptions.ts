import type { Exercise, PullupMode, WorkoutSet } from '../types/models';
import {
  isBenchPressExercise,
  isBodyweightModeCategory,
  isDeadliftExercise,
  isSquatExercise,
} from './finnish';
import { formatWeightNumber } from './metrics';

export type RawWeightOption = 'Assisted' | 'Bodyweight' | number;

export interface SliderStop {
  key: string;
  rawValue: RawWeightOption;
  primaryLabel: string;
  secondaryLabel: string;
  tickLabel: string;
  ariaValueText: string;
}

export function generateLinearStops(min: number, max: number, step: number): number[] {
  const stops: number[] = [];
  const count = Math.round((max - min) / step);
  for (let i = 0; i <= count; i++) {
    const val = Math.round((min + i * step) * 100) / 100;
    stops.push(val);
  }
  return stops;
}

export const REPS_RAW_OPTIONS: readonly number[] = generateLinearStops(1, 20, 1);

export const PULLUP_RAW_WEIGHT_OPTIONS: readonly RawWeightOption[] = [
  'Assisted',
  'Bodyweight',
  ...generateLinearStops(2.5, 30, 2.5),
];

export const BENCH_PRESS_RAW_WEIGHT_OPTIONS: readonly number[] = generateLinearStops(20, 120, 2.5);

export const SQUAT_RAW_WEIGHT_OPTIONS: readonly number[] = generateLinearStops(20, 150, 2.5);

export const DEADLIFT_RAW_WEIGHT_OPTIONS: readonly number[] = generateLinearStops(25, 180, 2.5);

export const DUMBBELL_RAW_WEIGHT_OPTIONS: readonly number[] = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40,
];

export const SINGLE_DUMBBELL_RAW_WEIGHT_OPTIONS: readonly number[] = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40,
];

export const CUSTOM_BARBELL_RAW_WEIGHT_OPTIONS: readonly number[] = generateLinearStops(
  20,
  140,
  2.5,
);

export const SMITH_RAW_WEIGHT_OPTIONS: readonly number[] = generateLinearStops(0, 140, 2.5);

export const MACHINE_RAW_WEIGHT_OPTIONS: readonly number[] = [
  ...generateLinearStops(2.5, 10, 1.25),
  ...generateLinearStops(12.5, 120, 2.5),
];

export const CABLE_CROSSOVER_RAW_WEIGHT_OPTIONS: readonly number[] = [
  ...generateLinearStops(2.5, 10, 1.25),
  ...generateLinearStops(12.5, 60, 2.5),
];

export function getRepsSliderStops(): SliderStop[] {
  return REPS_RAW_OPTIONS.map((rep) => ({
    key: `rep-${rep}`,
    rawValue: rep,
    primaryLabel: String(rep),
    secondaryLabel: rep === 1 ? 'toisto' : 'toistoa',
    tickLabel: String(rep),
    ariaValueText: `${rep} ${rep === 1 ? 'toisto' : 'toistoa'}`,
  }));
}

export function getRawWeightOptionsForExercise(exercise: Exercise): readonly RawWeightOption[] {
  if (isBodyweightModeCategory(exercise.category)) {
    return PULLUP_RAW_WEIGHT_OPTIONS;
  }

  if (exercise.category === 'dumbbell') {
    return DUMBBELL_RAW_WEIGHT_OPTIONS;
  }

  if (exercise.category === 'dumbbell_single') {
    return SINGLE_DUMBBELL_RAW_WEIGHT_OPTIONS;
  }

  if (exercise.category === 'smith') {
    return SMITH_RAW_WEIGHT_OPTIONS;
  }

  if (isBenchPressExercise(exercise)) {
    return BENCH_PRESS_RAW_WEIGHT_OPTIONS;
  }

  if (isSquatExercise(exercise)) {
    return SQUAT_RAW_WEIGHT_OPTIONS;
  }

  if (isDeadliftExercise(exercise)) {
    return DEADLIFT_RAW_WEIGHT_OPTIONS;
  }

  if (exercise.category === 'machine') {
    return MACHINE_RAW_WEIGHT_OPTIONS;
  }

  if (exercise.category === 'cable_crossover') {
    return CABLE_CROSSOVER_RAW_WEIGHT_OPTIONS;
  }

  return CUSTOM_BARBELL_RAW_WEIGHT_OPTIONS;
}

export function getWeightSliderStopsForExercise(exercise: Exercise): SliderStop[] {
  const rawOptions = getRawWeightOptionsForExercise(exercise);

  return rawOptions.map((opt) => {
    if (opt === 'Assisted') {
      return {
        key: 'assisted',
        rawValue: 'Assisted',
        primaryLabel: 'Kuminauha',
        secondaryLabel: 'vain toistot',
        tickLabel: 'Kumi',
        ariaValueText: 'Kuminauha',
      };
    }

    if (opt === 'Bodyweight') {
      return {
        key: 'bodyweight',
        rawValue: 'Bodyweight',
        primaryLabel: 'Kehonpaino',
        secondaryLabel: 'vain toistot',
        tickLabel: 'KP',
        ariaValueText: 'Kehonpaino',
      };
    }

    const formatted = formatWeightNumber(opt);

    if (isBodyweightModeCategory(exercise.category)) {
      return {
        key: `plus-${formatted}`,
        rawValue: opt,
        primaryLabel: `+${formatted} kg`,
        secondaryLabel: 'lisäpaino',
        tickLabel: `+${formatted}`,
        ariaValueText: `+${formatted} kg`,
      };
    }

    if (exercise.category === 'dumbbell') {
      return {
        key: `db-${formatted}`,
        rawValue: opt,
        primaryLabel: `${formatted} kg`,
        secondaryLabel: 'per kp',
        tickLabel: `${formatted}`,
        ariaValueText: `${formatted} kg per käsipaino`,
      };
    }

    if (exercise.category === 'cable_crossover') {
      return {
        key: `cc-${formatted}`,
        rawValue: opt,
        primaryLabel: `${formatted} kg`,
        secondaryLabel: 'per puoli',
        tickLabel: `${formatted}`,
        ariaValueText: `${formatted} kg per puoli`,
      };
    }

    return {
      key: `kg-${formatted}`,
      rawValue: opt,
      primaryLabel: `${formatted} kg`,
      secondaryLabel: 'paino',
      tickLabel: `${formatted}`,
      ariaValueText: `${formatted} kg`,
    };
  });
}

export function mapWeightStopToSetPayload(
  exercise: Exercise,
  stop: SliderStop,
): { pullupMode: PullupMode | null; weightKg: number | null } {
  if (isBodyweightModeCategory(exercise.category)) {
    if (stop.rawValue === 'Assisted') {
      return { pullupMode: 'assisted', weightKg: null };
    }
    if (stop.rawValue === 'Bodyweight') {
      return { pullupMode: 'bodyweight', weightKg: null };
    }
    return { pullupMode: 'weighted', weightKg: stop.rawValue };
  }

  if (stop.rawValue === 'Bodyweight' || stop.rawValue === 'Assisted') {
    return { pullupMode: null, weightKg: null };
  }

  return { pullupMode: null, weightKg: stop.rawValue };
}

function findNearestNumericStopIndex(stops: readonly SliderStop[], targetKg: number): number {
  let bestIdx = 0;
  let bestDist = Infinity;

  stops.forEach((stop, idx) => {
    if (typeof stop.rawValue !== 'number') return;
    const dist = Math.abs(stop.rawValue - targetKg);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = idx;
    }
  });

  return bestIdx;
}

export function resolveInitialRepsIndex(exercise: Exercise, lastSet?: WorkoutSet): number {
  const defaultReps =
    isBodyweightModeCategory(exercise.category) || exercise.category === 'smith'
      ? 8
      : exercise.category === 'barbell'
        ? 6
        : 10;

  const targetReps = lastSet ? Math.round(lastSet.reps) : defaultReps;
  const clamped = Math.max(1, Math.min(20, targetReps));
  return clamped - 1;
}

export function resolveInitialWeightIndex(
  exercise: Exercise,
  stops: readonly SliderStop[],
  lastSet?: WorkoutSet,
): number {
  if (stops.length <= 1) return 0;

  if (isBodyweightModeCategory(exercise.category)) {
    if (!lastSet) {
      const bwIdx = stops.findIndex((s) => s.rawValue === 'Bodyweight');
      return bwIdx >= 0 ? bwIdx : 0;
    }
    if (lastSet.pullupMode === 'assisted') {
      const idx = stops.findIndex((s) => s.rawValue === 'Assisted');
      return idx >= 0 ? idx : 0;
    }
    if (
      lastSet.pullupMode === 'bodyweight' ||
      lastSet.weightKg === null ||
      lastSet.weightKg <= 0
    ) {
      const idx = stops.findIndex((s) => s.rawValue === 'Bodyweight');
      return idx >= 0 ? idx : 0;
    }
    return findNearestNumericStopIndex(stops, lastSet.weightKg);
  }

  if (lastSet && lastSet.weightKg !== null) {
    return findNearestNumericStopIndex(stops, lastSet.weightKg);
  }

  let defaultKg = 40;
  if (exercise.category === 'dumbbell') {
    defaultKg = 18;
  } else if (exercise.category === 'dumbbell_single') {
    defaultKg = 10;
  } else if (exercise.category === 'smith') {
    defaultKg = 20;
  } else if (exercise.category === 'machine') {
    defaultKg = 35;
  } else if (exercise.category === 'cable_crossover') {
    defaultKg = 15;
  } else if (isDeadliftExercise(exercise)) {
    defaultKg = 80;
  } else if (isSquatExercise(exercise)) {
    defaultKg = 60;
  } else if (isBenchPressExercise(exercise)) {
    defaultKg = 60;
  }

  return findNearestNumericStopIndex(stops, defaultKg);
}

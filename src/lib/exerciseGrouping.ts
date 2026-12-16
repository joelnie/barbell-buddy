import type { Exercise, WorkoutSet } from '../types/models';

/** Keep first-seen exercise order and each lifter's original set order. */
export function groupWorkoutSets(
  sets: readonly WorkoutSet[],
  participantIds: readonly string[] = [],
) {
  const byExercise = new Map<string, WorkoutSet[]>();
  const rank = new Map(participantIds.map((id, index) => [id, index]));
  for (const set of sets) {
    // Retain historical sets even if their lifter no longer appears in the roster.
    if (!rank.has(set.lifterId)) rank.set(set.lifterId, rank.size);
    const group = byExercise.get(set.exerciseId);
    if (group) group.push(set);
    else byExercise.set(set.exerciseId, [set]);
  }

  return Array.from(byExercise, ([exerciseId, rows]) => ({
    exerciseId,
    sets: rows.sort((a, b) => rank.get(a.lifterId)! - rank.get(b.lifterId)!),
  }));
}

export interface ParsedExerciseName {
  baseName: string;
  variant: string | null;
}

export interface ExerciseVariantOption {
  exercise: Exercise;
  label: string;
}

export type ExerciseMenuEntry =
  | {
      kind: 'single';
      key: string;
      baseName: string;
      exercise: Exercise;
    }
  | {
      kind: 'group';
      key: string;
      baseName: string;
      variants: ExerciseVariantOption[];
    };

const TRAILING_BRACKETS_RE = /^(.+?)\s*\(([^()]+)\)\s*$/;
const UPPERCASE_VARIANT_ABBREVIATIONS = new Set(['kp', 'db', 'ez', 'kb', 'bb']);

export function parseExerciseVariantName(name: string): ParsedExerciseName {
  const trimmed = name.trim();
  const match = trimmed.match(TRAILING_BRACKETS_RE);
  if (!match) {
    return { baseName: trimmed, variant: null };
  }
  const baseName = match[1].trim();
  const variant = match[2].trim();
  if (!baseName || !variant) {
    return { baseName: trimmed, variant: null };
  }
  return { baseName, variant };
}

export function formatVariantLabel(variant: string): string {
  const trimmed = variant.trim();
  if (!trimmed) return '';
  const lower = trimmed.toLocaleLowerCase('fi');
  if (UPPERCASE_VARIANT_ABBREVIATIONS.has(lower)) {
    return trimmed.toLocaleUpperCase('fi');
  }
  return trimmed.charAt(0).toLocaleUpperCase('fi') + trimmed.slice(1);
}

export function buildExerciseMenuEntries(
  exercises: readonly Exercise[],
): ExerciseMenuEntry[] {
  const groups = new Map<
    string,
    {
      key: string;
      baseName: string;
      hasBracketedVariant: boolean;
      items: { exercise: Exercise; variant: string | null }[];
    }
  >();

  for (const exercise of exercises) {
    const parsed = parseExerciseVariantName(exercise.name);
    const key = parsed.baseName.toLocaleLowerCase('fi');
    const existing = groups.get(key);
    if (existing) {
      existing.hasBracketedVariant =
        existing.hasBracketedVariant || parsed.variant !== null;
      existing.items.push({ exercise, variant: parsed.variant });
    } else {
      groups.set(key, {
        key,
        baseName: parsed.baseName,
        hasBracketedVariant: parsed.variant !== null,
        items: [{ exercise, variant: parsed.variant }],
      });
    }
  }

  const entries: ExerciseMenuEntry[] = [];
  for (const group of groups.values()) {
    if (!group.hasBracketedVariant && group.items.length === 1) {
      entries.push({
        kind: 'single',
        key: group.key,
        baseName: group.baseName,
        exercise: group.items[0].exercise,
      });
      continue;
    }

    const variants: ExerciseVariantOption[] = group.items
      .map(({ exercise, variant }) => ({
        exercise,
        label: variant !== null ? formatVariantLabel(variant) : exercise.name.trim(),
      }))
      .sort(
        (a, b) =>
          a.label.localeCompare(b.label, 'fi', { sensitivity: 'base' }) ||
          a.exercise.id.localeCompare(b.exercise.id),
      );

    entries.push({
      kind: 'group',
      key: group.key,
      baseName: group.baseName,
      variants,
    });
  }

  return entries.sort((a, b) =>
    a.baseName.localeCompare(b.baseName, 'fi', { sensitivity: 'base' }),
  );
}

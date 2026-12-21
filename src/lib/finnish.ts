import type { Exercise, ExerciseCategory, ExerciseGroup } from '../types/models';

export const WEEKDAY_HEADERS = ['Ma', 'Ti', 'Ke', 'To', 'Pe', 'La', 'Su'] as const;

export const EXERCISE_GROUP_OPTIONS: readonly { id: ExerciseGroup; label: string }[] = [
  { id: 'upper', label: 'Yläkroppa' },
  { id: 'lower', label: 'Alakroppa' },
  { id: 'core', label: 'Keskikroppa' },
];

export function isValidExerciseGroup(value: unknown): value is ExerciseGroup {
  return value === 'upper' || value === 'lower' || value === 'core';
}

export function isBodyweightModeCategory(category: ExerciseCategory): boolean {
  return category === 'bodyweight' || category === 'pullup';
}

export const EXERCISE_CATEGORY_OPTIONS: readonly {
  id: ExerciseCategory;
  label: string;
}[] = [
  { id: 'barbell', label: 'Levytanko (kg)' },
  { id: 'smith', label: 'Smith (tanko = 0 kg)' },
  { id: 'dumbbell', label: 'Käsipaino (x2) (kg / kp)' },
  { id: 'dumbbell_single', label: 'Käsipaino (x1) (kg)' },
  { id: 'machine', label: 'Laite / Talja (kg)' },
  { id: 'cable_crossover', label: 'Ristitalja (kg / puoli)' },
  { id: 'bodyweight', label: 'Kehonpaino (Kuminauha / Kehonpaino / +kg)' },
];

export function isValidExerciseCategory(value: unknown): value is ExerciseCategory {
  return (
    value === 'pullup' ||
    value === 'barbell' ||
    value === 'smith' ||
    value === 'dumbbell' ||
    value === 'dumbbell_single' ||
    value === 'bodyweight' ||
    value === 'machine' ||
    value === 'cable_crossover'
  );
}

export function getExerciseCategoryLabel(category: ExerciseCategory): string {
  switch (category) {
    case 'bodyweight':
    case 'pullup':
      return 'Kehonpaino (Kuminauha / Kehonpaino / +kg)';
    case 'dumbbell':
      return 'Käsipaino (x2) (kg / kp)';
    case 'dumbbell_single':
      return 'Käsipaino (x1) (kg)';
    case 'barbell':
      return 'Levytanko (kg)';
    case 'smith':
      return 'Smith (tanko = 0 kg)';
    case 'machine':
      return 'Laite / Talja (kg)';
    case 'cable_crossover':
      return 'Ristitalja (kg / puoli)';
  }
}

export function getExerciseGroupLabel(group: ExerciseGroup): string {
  switch (group) {
    case 'upper':
      return 'Yläkroppa';
    case 'lower':
      return 'Alakroppa';
    case 'core':
      return 'Keskikroppa';
  }
}

export function inferExerciseBodyGroup(
  name: string,
  category?: ExerciseCategory,
): ExerciseGroup {
  if (category === 'pullup') return 'upper';
  const norm = name.trim().toLowerCase();

  // Check core patterns before lower patterns (e.g. "jalkojen nosto" is core)
  const corePatterns = [
    'vatsa',
    'lankku',
    'rutistus',
    'voimapyörä',
    'ab wheel',
    'dragon flag',
    'jalkojennosto',
    'jalkojen nosto',
    'polvien nosto',
    'selänojennus',
    'selän ojennus',
    'alaselkä',
    'kylki',
    'vartalonkierto',
    'kaapelikierto',
    'russian twist',
    'pallof',
    'dead bug',
    'bird dog',
    'hollow',
    'keskivartalo',
    'keskikroppa',
    'core',
    'crunch',
    'plank',
    'sit-up',
    'situp',
    'leg raise',
    'knee raise',
    'back extension',
    'hyperextension',
    'woodchop',
  ];
  if (corePatterns.some((pattern) => norm.includes(pattern))) {
    return 'core';
  }

  const lowerPatterns = [
    'kyykky',
    'maastaveto',
    'mave',
    'sjmv',
    'suorin jaloin',
    'romanialainen',
    'sumoveto',
    'jalka',
    'reisi',
    'reiden',
    'pakara',
    'lantio',
    'pohje',
    'prässi',
    'askel',
    'bulgarialainen',
    'loitonnus',
    'lähennys',
    'hyvää huomenta',
    'squat',
    'deadlift',
    'lunge',
    'leg press',
    'leg curl',
    'leg extension',
    'calf',
    'glute',
    'hip thrust',
    'rdl',
    'good morning',
    'nordic',
    'hamstring',
    'quad',
  ];
  if (lowerPatterns.some((pattern) => norm.includes(pattern))) {
    return 'lower';
  }

  return 'upper';
}

export const FINNISH_HERO_PHRASE_TEMPLATES: readonly string[] = [
  'Valmiina treenaamaan, <user>?',
  'Näytä niille, <user>!',
  '<user>, tänään liikkuu rauta!',
  'Sohva voi odottaa, tanko ei.',
  'Ensin treeni, sitten herkku.',
  'Jalkapäivää ei skipata, piste.',
  'Painovoima on tänään vain ehdotus.',
  'Peili kiittää myöhemmin.',
  'Hiki on rasvan itkua.',
  'Vähemmän puhetta, enemmän rautaa!',
  'Tänään rikotaan ennätyksiä, ei lupauksia.',
  'Selitykset jäävät pukuhuoneeseen.',
  'Maitohapot ovat vain hauiksen halauksia.',
  'Lihakset eivät kasva Netflixiä katsomalla.',
  'Huomisen sinä kiittää tätä päivää.',
  'Kroppa valittaa, sinä et kuuntele.',
  'Proteiinipirtelö pitää ansaita!',
  'Pumppi päälle, maailma odottakoon.',
  'Tanko on yksinäinen, mene moikkaamaan!',
  'Tänään kyykätään, huomenna ontutaan.',
  'Ole se, jota levytangot pelkäävät.',
  'Ei se paino itsestään nouse!',
];

export function formatHeroPhrase(template: string, userName: string): string {
  return template.replace(/<user>/g, userName);
}

export function pickRandomHeroPhraseTemplate(
  excludeTemplate?: string,
  randomFn: () => number = Math.random,
): string {
  const pool =
    excludeTemplate && FINNISH_HERO_PHRASE_TEMPLATES.length > 1
      ? FINNISH_HERO_PHRASE_TEMPLATES.filter((item) => item !== excludeTemplate)
      : FINNISH_HERO_PHRASE_TEMPLATES;
  const idx = Math.max(0, Math.min(pool.length - 1, Math.floor(randomFn() * pool.length)));
  return pool[idx];
}

const BUILTIN_EXERCISE_TRANSLATIONS: Record<string, string> = {
  'pull-ups': 'Leuanveto',
  pullups: 'Leuanveto',
  leuanveto: 'Leuanveto',
  'bench press': 'Penkkipunnerrus',
  penkkipunnerrus: 'Penkkipunnerrus',
  'incline dumbbell bench press': 'Vinopenkki käsipainoilla',
  'vinopenkki käsipainoilla': 'Vinopenkki käsipainoilla',
  deadlift: 'Maastaveto',
  maastaveto: 'Maastaveto',
  squat: 'Kyykky',
  kyykky: 'Kyykky',
};

export function localizeExerciseName(name: string): string {
  const key = name.trim().toLowerCase();
  return BUILTIN_EXERCISE_TRANSLATIONS[key] ?? name.trim();
}

export function localizeExercise(exercise: Exercise): Exercise {
  const localizedName = localizeExerciseName(exercise.name);
  if (localizedName === exercise.name) return exercise;
  return {
    ...exercise,
    name: localizedName,
  };
}

export function compareExercisesAlphabetically(
  a: Pick<Exercise, 'id' | 'name'>,
  b: Pick<Exercise, 'id' | 'name'>,
): number {
  return (
    a.name.localeCompare(b.name, 'fi', { sensitivity: 'base' }) ||
    a.id.localeCompare(b.id)
  );
}

export function sortExercisesAlphabetically<T extends Pick<Exercise, 'id' | 'name'>>(
  exercises: readonly T[],
): T[] {
  return [...exercises].sort(compareExercisesAlphabetically);
}

type ExerciseIdentity = Pick<Exercise, 'id' | 'name'> &
  Partial<Pick<Exercise, 'isBuiltin' | 'sortOrder'>>;

export function isBenchPressExercise(exercise: ExerciseIdentity): boolean {
  const norm = exercise.name.trim().toLowerCase();
  return (
    exercise.id === 'ex-bench-press' ||
    Boolean(exercise.isBuiltin && exercise.sortOrder === 2) ||
    norm === 'penkki' ||
    norm === 'bench press' ||
    norm === 'penkkipunnerrus'
  );
}

export function findDefaultSessionExercise<T extends ExerciseIdentity>(
  exercises: readonly T[],
): T | undefined {
  if (exercises.length === 0) return undefined;
  return (
    exercises.find((e) => e.name.trim().toLowerCase() === 'penkki') ??
    exercises.find((e) => {
      const norm = e.name.trim().toLowerCase();
      return norm === 'penkkipunnerrus' || norm === 'bench press';
    }) ??
    exercises.find((e) => isBenchPressExercise(e)) ??
    exercises[0]
  );
}

export function isSquatExercise(exercise: ExerciseIdentity): boolean {
  const norm = exercise.name.trim().toLowerCase();
  return (
    exercise.id === 'ex-squat' ||
    Boolean(exercise.isBuiltin && exercise.sortOrder === 5) ||
    norm === 'squat' ||
    norm === 'kyykky'
  );
}

export function findDefaultExerciseForGroup<T extends ExerciseIdentity>(
  exercises: readonly T[],
  group: ExerciseGroup,
): T | undefined {
  if (exercises.length === 0) return undefined;
  if (group === 'upper') {
    return findDefaultSessionExercise(exercises);
  }
  if (group === 'lower') {
    return (
      exercises.find((e) => e.name.trim().toLowerCase() === 'kyykky (2-j)') ??
      exercises.find((e) => isSquatExercise(e)) ??
      exercises[0]
    );
  }
  return exercises[0];
}

export function isDeadliftExercise(exercise: ExerciseIdentity): boolean {
  const norm = exercise.name.trim().toLowerCase();
  return (
    exercise.id === 'ex-deadlift' ||
    Boolean(exercise.isBuiltin && exercise.sortOrder === 4) ||
    norm === 'deadlift' ||
    norm === 'maastaveto'
  );
}

export function inferExercisePerSide(name: string, bodyGroup: ExerciseGroup): boolean {
  const norm = name.trim().toLowerCase();
  if (norm.includes('bulgarialainen kyykky')) {
    return true;
  }
  if (bodyGroup === 'lower' && norm.includes('1-j')) {
    return true;
  }
  if (
    bodyGroup === 'upper' &&
    (norm.includes('olkapää ulkokierto') || norm === 'vipunosto (talja)')
  ) {
    return true;
  }
  return false;
}

export function isPerSideExercise(
  exercise: Pick<Exercise, 'name' | 'bodyGroup' | 'isPerSide'>,
): boolean {
  if (typeof exercise.isPerSide === 'boolean') {
    return exercise.isPerSide;
  }
  return inferExercisePerSide(exercise.name, exercise.bodyGroup);
}

export function isInclineDumbbellBenchExercise(exercise: ExerciseIdentity): boolean {
  const norm = exercise.name.trim().toLowerCase();
  return (
    exercise.id === 'ex-incline-db-bench' ||
    Boolean(exercise.isBuiltin && exercise.sortOrder === 3) ||
    norm === 'incline dumbbell bench press' ||
    norm === 'vinopenkki käsipainoilla'
  );
}

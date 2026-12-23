import { describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { LocalRealtimeStore } from '../lib/localStore';
import { computeSessionExpiryIso, formatLocalDate } from '../lib/dates';
import {
  FINNISH_HERO_PHRASE_TEMPLATES,
  formatHeroPhrase,
  inferExerciseBodyGroup,
  inferExercisePerSide,
  localizeExerciseName,
} from '../lib/finnish';
import { STARTER_EXERCISES } from '../lib/seedData';
import {
  classifyWorkoutDayFocus,
  computeLifterInsights,
  computeProgressionByLifter,
} from '../lib/metrics';
import {
  getRawWeightOptionsForExercise,
  getRepsSliderStops,
  getWeightSliderStopsForExercise,
} from '../lib/sliderOptions';
import {
  buildExerciseMenuEntries,
  formatVariantLabel,
  parseExerciseVariantName,
} from '../lib/exerciseGrouping';

async function selectExerciseOption(
  user: ReturnType<typeof userEvent.setup>,
  triggerLabel: 'Liike' | 'Kehityksen liike',
  exerciseName: string,
) {
  await user.click(screen.getByLabelText(triggerLabel));
  const listbox = screen.getByRole('listbox', { name: triggerLabel });
  await user.click(within(listbox).getByRole('option', { name: exerciseName }));
}

async function getExerciseMenuOptionLabels(
  user: ReturnType<typeof userEvent.setup>,
  triggerLabel: 'Liike' | 'Kehityksen liike',
): Promise<string[]> {
  await user.click(screen.getByLabelText(triggerLabel));
  const listbox = screen.getByRole('listbox', { name: triggerLabel });
  const labels = within(listbox)
    .getAllByRole('option')
    .map((opt) => opt.textContent ?? '');
  await user.click(screen.getByRole('button', { name: 'Sulje' }));
  return labels;
}

async function enterJoelKeypadPin(user: ReturnType<typeof userEvent.setup>, digits: string[]) {
  const dialog = await screen.findByRole('dialog', { name: /vaihda käyttäjäksi joel/i });
  for (const d of digits) {
    await user.click(within(dialog).getByRole('button', { name: d }));
  }
}

describe('Barbell Buddy PWA (Suomi)', () => {
  it('seeds Julie (pink), Joel, Leevi, and Tuomas plus all 5 starter exercises in Finnish and migrates legacy stores', async () => {
    const store = new LocalRealtimeStore({ storageKey: 'test-seed' });
    await store.initialize();
    const snap = store.getSnapshot();

    expect(snap.lifters.map((l) => l.name)).toEqual(['Julie', 'Joel', 'Leevi', 'Tuomas']);
    expect(snap.lifters.find((l) => l.name === 'Julie')?.avatarColor).toBe('#ec4899');
    expect(snap.lifters.find((l) => l.name === 'Joel')?.isAdmin).toBe(true);
    expect(snap.exercises.map((e) => e.name)).toEqual([
      'Kyykky',
      'Leuanveto',
      'Maastaveto',
      'Penkkipunnerrus',
      'Vinopenkki käsipainoilla',
    ]);

    // Legacy localStorage store with red Julie (#f43f5e) and without Tuomas auto-migrates once
    localStorage.setItem(
      'test-legacy-migration',
      JSON.stringify({
        lifters: [
          { id: 'lifter-julie', name: 'Julie', avatarColor: '#f43f5e', isAdmin: false, createdAt: '2026-01-01T00:00:00Z' },
          { id: 'lifter-joel', name: 'Joel', avatarColor: '#10b981', isAdmin: true, createdAt: '2026-01-01T00:00:01Z' },
          { id: 'lifter-leevi', name: 'Leevi', avatarColor: '#3b82f6', isAdmin: false, createdAt: '2026-01-01T00:00:02Z' },
        ],
        exercises: STARTER_EXERCISES,
        sessions: [],
        sets: [],
      }),
    );
    const migratedStore = new LocalRealtimeStore({ storageKey: 'test-legacy-migration' });
    await migratedStore.initialize();
    const migratedLifters = migratedStore.getSnapshot().lifters;
    expect(migratedLifters.map((l) => l.name)).toEqual(['Julie', 'Joel', 'Leevi', 'Tuomas']);
    expect(migratedLifters.find((l) => l.name === 'Julie')?.avatarColor).toBe('#ec4899');
    migratedStore.dispose();

    // Existing English Supabase / localStorage exercise rows localize seamlessly to Finnish
    expect(localizeExerciseName('Pull-ups')).toBe('Leuanveto');
    expect(localizeExerciseName('Bench Press')).toBe('Penkkipunnerrus');
    expect(localizeExerciseName('Incline Dumbbell Bench Press')).toBe('Vinopenkki käsipainoilla');
    expect(localizeExerciseName('Deadlift')).toBe('Maastaveto');
    expect(localizeExerciseName('Squat')).toBe('Kyykky');

    // Weight stop matcher recognizes both English and Finnish built-in names
    expect(
      getRawWeightOptionsForExercise({
        id: 'uuid-from-supabase-1',
        name: 'Deadlift',
        category: 'barbell',
        bodyGroup: 'lower',
        isBuiltin: true,
        sortOrder: 4,
        createdAt: '2026-01-01T00:00:00.000Z',
      })[0],
    ).toBe(25);
    expect(
      getRawWeightOptionsForExercise({
        id: 'uuid-from-supabase-2',
        name: 'Bench Press',
        category: 'barbell',
        bodyGroup: 'upper',
        isBuiltin: true,
        sortOrder: 2,
        createdAt: '2026-01-01T00:00:00.000Z',
      }).slice(-1)[0],
    ).toBe(120);
    expect(
      getRawWeightOptionsForExercise({
        id: 'uuid-from-supabase-3',
        name: 'Squat',
        category: 'barbell',
        bodyGroup: 'lower',
        isBuiltin: true,
        sortOrder: 5,
        createdAt: '2026-01-01T00:00:00.000Z',
      }).slice(-1)[0],
    ).toBe(150);

    store.dispose();
  });

  it('includes all 22 variating Finnish motivational phrases and substitutes <user> on the idle view', async () => {
    expect(FINNISH_HERO_PHRASE_TEMPLATES).toHaveLength(22);
    expect(formatHeroPhrase('Valmiina treenaamaan, <user>?', 'Julie')).toBe(
      'Valmiina treenaamaan, Julie?',
    );
    expect(formatHeroPhrase('Näytä niille, <user>!', 'Joel')).toBe('Näytä niille, Joel!');
    expect(formatHeroPhrase('<user>, tänään liikkuu rauta!', 'Leevi')).toBe(
      'Leevi, tänään liikkuu rauta!',
    );
    expect(FINNISH_HERO_PHRASE_TEMPLATES).toContain('Sohva voi odottaa, tanko ei.');
    expect(FINNISH_HERO_PHRASE_TEMPLATES).toContain('Ei se paino itsestään nouse!');

    const store = new LocalRealtimeStore({ storageKey: 'test-hero-phrases' });
    await store.initialize();
    localStorage.setItem('phrase-user', 'lifter-julie');
    render(<App store={store} mainUserStorageKey="phrase-user" />);

    const heading = await screen.findByTestId('idle-hero-greeting');
    const validForJulie = FINNISH_HERO_PHRASE_TEMPLATES.map((t) => formatHeroPhrase(t, 'Julie'));
    expect(validForJulie).toContain(heading.textContent);

    store.dispose();
  });

  it('marks only the current lifter’s distinct, non-deleted training days this week', async () => {
    const store = new LocalRealtimeStore({ storageKey: 'test-home-week' });
    await store.initialize();
    const today = formatLocalDate();
    const lastWeek = new Date();
    lastWeek.setDate(lastWeek.getDate() - 7);
    const completeWorkout = async (lifterId: string, sessionDate: string) => {
      const session = await store.createSession({
        createdBy: lifterId,
        participantIds: [lifterId],
        sessionDate,
      });
      await store.endSession(session.id);
      return session.id;
    };
    await completeWorkout('lifter-julie', formatLocalDate(lastWeek));
    await completeWorkout('lifter-leevi', today);
    const first = await completeWorkout('lifter-julie', today);
    const second = await completeWorkout('lifter-julie', today);
    localStorage.setItem('week-user', 'lifter-julie');
    render(<App store={store} mainUserStorageKey="week-user" />);

    const week = await screen.findByRole('list', { name: 'Viikon treenipäivät' });
    expect(within(week).getAllByRole('listitem')).toHaveLength(7);
    expect(screen.getByText('treenipäivä')).toHaveTextContent('1 treenipäivä');
    expect(within(week).getByLabelText(`${today}, treenipäivä`)).toHaveAttribute('aria-current', 'date');
    await act(() => store.deleteSession(first));
    expect(within(week).getByLabelText(`${today}, treenipäivä`)).toBeInTheDocument();
    await act(() => store.deleteSession(second));
    expect(screen.getByText('treenipäivää')).toHaveTextContent('0 treenipäivää');
    expect(within(week).getByLabelText(today)).toHaveAttribute('aria-current', 'date');
    store.dispose();
  });

  it('scopes live sessions strictly to selected participants and allows parallel same-day sessions', async () => {
    const sharedStorageKey = 'test-parallel-sessions';
    const channelName = 'test-parallel-chan';

    const storeJoel = new LocalRealtimeStore({ storageKey: sharedStorageKey, channelName });
    const storeLeevi = new LocalRealtimeStore({ storageKey: sharedStorageKey, channelName });
    const storeJulie = new LocalRealtimeStore({ storageKey: sharedStorageKey, channelName });

    await Promise.all([
      storeJoel.initialize(),
      storeLeevi.initialize(),
      storeJulie.initialize(),
    ]);

    // Joel starts a session for Joel + Leevi (excluding Julie) today
    const today = formatLocalDate();
    const sessionJoelLeevi = await storeJoel.createSession({
      createdBy: 'lifter-joel',
      participantIds: ['lifter-joel', 'lifter-leevi'],
      sessionDate: today,
    });

    expect(sessionJoelLeevi.participantIds).toEqual(['lifter-joel', 'lifter-leevi']);

    // Render Leevi's phone -> immediately sees the active session created by Joel!
    localStorage.setItem('leevi-main-user', 'lifter-leevi');
    const leeviView = render(
      <App store={storeLeevi} mainUserStorageKey="leevi-main-user" />,
    );
    expect(await leeviView.findByText(new RegExp(`Treeni ${today}`, 'i'))).toBeInTheDocument();
    expect(leeviView.getByRole('button', { name: /Lopeta treeni/i })).toBeInTheDocument();
    leeviView.unmount();

    // Render Julie's phone -> does NOT enter Joel+Leevi's editable session; sees "Uusi treeni" + read-only live view!
    const user = userEvent.setup();
    localStorage.setItem('julie-main-user', 'lifter-julie');
    render(<App store={storeJulie} mainUserStorageKey="julie-main-user" />);

    expect(await screen.findByTestId('idle-hero-greeting')).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(`Treeni ${today}`, 'i'))).not.toBeInTheDocument();

    // Julie opens "Uusi treeni" -> Joel & Leevi are marked busy in another active session, while Julie can start her own session!
    await user.click(screen.getByRole('button', { name: /Uusi treeni/i }));
    expect(screen.getAllByText(/Toisessa käynnissä olevassa treenissä/i)).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: /Aloita treeni \(1\)/i }));
    expect(await screen.findByText(/Lisää sarja \(Julie\)/i)).toBeInTheDocument();

    // Verify 2 distinct active sessions exist on the exact same day
    const allSessions = storeJulie.getSnapshot().sessions;
    expect(allSessions.filter((s) => s.status === 'active')).toHaveLength(2);

    storeJoel.dispose();
    storeLeevi.dispose();
    storeJulie.dispose();
  });

  it('syncs sets in real time when one partner logs a set for another', async () => {
    const sharedStorageKey = 'test-realtime-sync';
    const channelName = 'test-realtime-chan';

    const storeA = new LocalRealtimeStore({ storageKey: sharedStorageKey, channelName });
    const storeB = new LocalRealtimeStore({ storageKey: sharedStorageKey, channelName });
    await Promise.all([storeA.initialize(), storeB.initialize()]);

    await storeA.createSession({
      createdBy: 'lifter-julie',
      participantIds: ['lifter-julie', 'lifter-leevi'],
    });

    const user = userEvent.setup();
    localStorage.setItem('phone-julie', 'lifter-julie');
    render(<App store={storeB} mainUserStorageKey="phone-julie" />);

    expect(await screen.findByText(/Ei vielä kirjattuja sarjoja/i)).toBeInTheDocument();

    // Leevi (on storeA / another phone) logs a Penkkipunnerrus set of 55 kg x 8 for Julie
    const activeSessionId = storeA.getSnapshot().sessions[0].id;
    await act(async () => {
      await storeA.addSet({
        sessionId: activeSessionId,
        lifterId: 'lifter-julie',
        exerciseId: 'ex-bench-press',
        weightKg: 55,
        reps: 8,
        loggedBy: 'lifter-leevi',
      });
    });

    // Julie's rendered UI updates automatically via BroadcastChannel without reloading!
    expect(await screen.findByText(/55 kg × 8 toistoa/i)).toBeInTheDocument();
    expect(screen.getByText(/\(kirjasi Leevi\)/i)).toBeInTheDocument();

    // Julie can also log a set for Leevi directly from her UI using the 2-step group + exercise picker and sliders
    const lifterPicker = screen.getByRole('group', { name: 'Kenelle kirjataan' });
    await user.click(within(lifterPicker).getByRole('button', { name: 'Leevi' }));
    await user.click(within(screen.getByRole('group', { name: 'Liikeryhmä' })).getByRole('button', { name: 'Alakroppa' }));
    await selectExerciseOption(user, 'Liike', 'Kyykky');

    const squatEx = STARTER_EXERCISES.find((e) => e.id === 'ex-squat')!;
    const squatStops = getWeightSliderStopsForExercise(squatEx);
    const idx110 = squatStops.findIndex((s) => s.rawValue === 110);

    fireEvent.change(screen.getByRole('slider', { name: 'Paino' }), {
      target: { value: String(idx110) },
    });
    fireEvent.change(screen.getByRole('slider', { name: 'Toistot' }), {
      target: { value: '4' }, // index 4 => 5 reps
    });

    const submitSet = screen.getByRole('button', { name: /Lisää sarja \(Leevi\)/i });
    expect(submitSet).toHaveTextContent('5 × 110 kg');
    await user.click(submitSet);

    expect(await screen.findByText(/110 kg × 5 toistoa/i)).toBeInTheDocument();
    expect(storeA.getSnapshot().sets).toHaveLength(2);

    storeA.dispose();
    storeB.dispose();
  });

  it('defines exact discrete slider stops for Reps (1-20), Pull-ups (Kuminauha/Kehonpaino/+kg), Bench, Squat, Deadlift (25-180), and Dumbbells', () => {
    const repsStops = getRepsSliderStops();
    expect(repsStops).toHaveLength(20);
    expect(repsStops[0].rawValue).toBe(1);
    expect(repsStops[19].rawValue).toBe(20);

    const pullups = STARTER_EXERCISES.find((e) => e.id === 'ex-pullups')!;
    expect(getRawWeightOptionsForExercise(pullups)).toEqual([
      'Assisted',
      'Bodyweight',
      2.5,
      5,
      7.5,
      10,
      12.5,
      15,
      17.5,
      20,
      22.5,
      25,
      27.5,
      30,
    ]);
    const pullupStops = getWeightSliderStopsForExercise(pullups);
    expect(pullupStops[0].primaryLabel).toBe('Kuminauha');
    expect(pullupStops[1].primaryLabel).toBe('Kehonpaino');

    const bench = STARTER_EXERCISES.find((e) => e.id === 'ex-bench-press')!;
    const benchOpts = getRawWeightOptionsForExercise(bench);
    expect(benchOpts[0]).toBe(20);
    expect(benchOpts[1]).toBe(22.5);
    expect(benchOpts[benchOpts.length - 1]).toBe(120);
    expect(benchOpts).toHaveLength(41);

    const squat = STARTER_EXERCISES.find((e) => e.id === 'ex-squat')!;
    const squatOpts = getRawWeightOptionsForExercise(squat);
    expect(squatOpts[0]).toBe(20);
    expect(squatOpts[1]).toBe(22.5);
    expect(squatOpts[squatOpts.length - 1]).toBe(150);
    expect(squatOpts).toHaveLength(53);

    const deadlift = STARTER_EXERCISES.find((e) => e.id === 'ex-deadlift')!;
    const deadliftOpts = getRawWeightOptionsForExercise(deadlift);
    expect(deadliftOpts[0]).toBe(25);
    expect(deadliftOpts[1]).toBe(27.5);
    expect(deadliftOpts[deadliftOpts.length - 1]).toBe(180);
    expect(deadliftOpts).toHaveLength(63);

    const inclineDb = STARTER_EXERCISES.find((e) => e.id === 'ex-incline-db-bench')!;
    expect(getRawWeightOptionsForExercise(inclineDb)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40,
    ]);

    // Custom dumbbell (x2) exercise uses 1..10 by 1, then 12..40 by 2
    expect(
      getRawWeightOptionsForExercise({
        id: 'ex-custom-curl',
        name: 'Hauiskääntö käsipainoilla',
        category: 'dumbbell',
        bodyGroup: 'upper',
        isBuiltin: false,
        sortOrder: 99,
        createdAt: '2026-11-24T00:00:00.000Z',
      }),
    ).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40,
    ]);

    // Single dumbbell ("Käsipaino (x1)") uses 1..10 by 1, then 12..40 by 2
    expect(
      getRawWeightOptionsForExercise({
        id: 'ex-yliveto',
        name: 'Yliveto',
        category: 'dumbbell_single',
        bodyGroup: 'upper',
        isBuiltin: false,
        sortOrder: 101,
        createdAt: '2026-11-24T00:00:00.000Z',
      }),
    ).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40,
    ]);

    // Machine / Cable ("Laite / Talja") uses 2.5..10 kg by 1.25 kg, then 12.5..120 kg by 2.5 kg
    const machineOpts = getRawWeightOptionsForExercise({
      id: 'ex-lat-pulldown',
      name: 'Ylätalja',
      category: 'machine',
      bodyGroup: 'upper',
      isBuiltin: false,
      sortOrder: 102,
      createdAt: '2026-11-24T00:00:00.000Z',
    });
    expect(machineOpts.slice(0, 8)).toEqual([2.5, 3.75, 5, 6.25, 7.5, 8.75, 10, 12.5]);
    expect(machineOpts[machineOpts.length - 1]).toBe(120);
    expect(machineOpts).toHaveLength(51);

    // Cable crossover ("Ristitalja (kg / puoli)") uses 2.5..10 kg by 1.25 kg, then 12.5..60 kg by 2.5 kg
    const cableCrossoverOpts = getRawWeightOptionsForExercise({
      id: 'ex-cable-fly',
      name: 'Rintaprässi ristitaljassa',
      category: 'cable_crossover',
      bodyGroup: 'upper',
      isBuiltin: false,
      sortOrder: 103,
      createdAt: '2026-11-24T00:00:00.000Z',
    });
    expect(cableCrossoverOpts.slice(0, 8)).toEqual([2.5, 3.75, 5, 6.25, 7.5, 8.75, 10, 12.5]);
    expect(cableCrossoverOpts[cableCrossoverOpts.length - 1]).toBe(60);
    expect(cableCrossoverOpts).toHaveLength(27);

    // Custom bodyweight exercise uses unified Kuminauha / Kehonpaino / +kg stops
    expect(
      getRawWeightOptionsForExercise({
        id: 'ex-custom-dips',
        name: 'Etunojapunnerrus',
        category: 'bodyweight',
        bodyGroup: 'upper',
        isBuiltin: false,
        sortOrder: 100,
        createdAt: '2026-11-24T00:00:00.000Z',
      }),
    ).toEqual([
      'Assisted',
      'Bodyweight',
      2.5,
      5,
      7.5,
      10,
      12.5,
      15,
      17.5,
      20,
      22.5,
      25,
      27.5,
      30,
    ]);
  });

  it('renders 5-slot scrollable wheel sliders (middle highlighted, ±1 shadier, ±2 barely visible, ±3+ hidden, no range info widgets) and logs sets via drag, wheel, and +/-', async () => {
    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-pullups-sliders' });
    await store.initialize();

    localStorage.setItem('pullup-user', 'lifter-julie');
    render(<App store={store} mainUserStorageKey="pullup-user" />);

    await user.click(await screen.findByRole('button', { name: /Uusi treeni/i }));
    await user.click(screen.getByRole('button', { name: /Aloita treeni/i }));

    // Starting a new session defaults to Penkkipunnerrus; select Leuanveto to test pull-up wheel stops
    expect(screen.getByLabelText('Liike')).toHaveAttribute(
      'data-selected-exercise-id',
      'ex-bench-press',
    );
    await selectExerciseOption(user, 'Liike', 'Leuanveto');
    expect(screen.getByLabelText('Liike')).toHaveAttribute(
      'data-selected-exercise-id',
      'ex-pullups',
    );

    // Info range widgets ("1–30", "Kumi–+30") are dropped
    expect(screen.queryByText('1–30')).not.toBeInTheDocument();
    expect(screen.queryByText('Kumi–+30')).not.toBeInTheDocument();

    const repsSlider = screen.getByRole('slider', { name: 'Toistot' });
    const weightSlider = screen.getByRole('slider', { name: 'Paino' });
    const repsTrack = screen.getByTestId('reps-slider-track');
    const weightTrack = screen.getByTestId('weight-slider-track');

    // Default for Leuanveto when user has no history yet: Kehonpaino (index 1) and 8 toistoa (index 7)
    expect(weightSlider).toHaveAttribute('aria-valuetext', 'Kehonpaino');
    expect(repsSlider).toHaveAttribute('aria-valuetext', '8 toistoa');

    // Verify 5-slot wheel visibility tiers around 8 toistoa:
    // offset 0 ("8") => middle highlighted (opacity 1)
    // offset ±1 ("9", "7") => shadier (opacity 0.5)
    // offset ±2 ("10", "6") => barely visible (opacity 0.18)
    // offset ±3 ("11", "5") => not visible / not rendered
    const slot0 = repsTrack.querySelector('[data-wheel-offset="0"]') as HTMLElement;
    const slotPlus1 = repsTrack.querySelector('[data-wheel-offset="1"]') as HTMLElement;
    const slotMinus1 = repsTrack.querySelector('[data-wheel-offset="-1"]') as HTMLElement;
    const slotPlus2 = repsTrack.querySelector('[data-wheel-offset="2"]') as HTMLElement;
    const slotMinus2 = repsTrack.querySelector('[data-wheel-offset="-2"]') as HTMLElement;
    expect(slot0).toHaveTextContent('8');
    expect(slot0.style.opacity).toBe('1');
    expect(slotPlus1).toHaveTextContent('9');
    expect(slotPlus1.style.opacity).toBe('0.5');
    expect(slotMinus1).toHaveTextContent('7');
    expect(slotMinus1.style.opacity).toBe('0.5');
    expect(slotPlus2).toHaveTextContent('10');
    expect(slotPlus2.style.opacity).toBe('0.18');
    expect(slotMinus2).toHaveTextContent('6');
    expect(slotMinus2.style.opacity).toBe('0.18');
    expect(repsTrack.querySelector('[data-wheel-offset="3"]')).toBeNull();
    expect(repsTrack.querySelector('[data-wheel-offset="-3"]')).toBeNull();

    // 1. Step down 1 notch on Paino -> Kuminauha (index 0); scroll wheel + button on Toistot -> 10 toistoa
    await user.click(screen.getByRole('button', { name: 'Vähennä painoa' }));
    expect(weightSlider).toHaveAttribute('aria-valuetext', 'Kuminauha');
    fireEvent.wheel(repsTrack, { deltaY: -40 });
    expect(repsSlider).toHaveAttribute('aria-valuetext', '9 toistoa');
    await user.click(screen.getByRole('button', { name: 'Lisää toistoja' }));
    expect(repsSlider).toHaveAttribute('aria-valuetext', '10 toistoa');

    await user.click(screen.getByRole('button', { name: /Lisää sarja \(Julie\)/i }));
    expect(await screen.findByText(/Kuminauha × 10 toistoa/i)).toBeInTheDocument();

    // 2. Step up 1 notch on Paino -> Kehonpaino (index 1), set Toistot to 7 (index 6)
    await user.click(screen.getByRole('button', { name: 'Lisää painoa' }));
    expect(weightSlider).toHaveAttribute('aria-valuetext', 'Kehonpaino');
    fireEvent.change(repsSlider, { target: { value: '6' } });
    await user.click(screen.getByRole('button', { name: /Lisää sarja \(Julie\)/i }));
    expect(await screen.findByText(/Kehonpaino × 7 toistoa/i)).toBeInTheDocument();

    // 3. Weighted Pull-ups via vertical touch-drag scrolling on the wheel!
    // From Kehonpaino, a 200px downward drag advances five stops to +12.5 kg.
    expect(weightTrack).toHaveClass('touch-none', 'bb-slider-track');
    fireEvent.pointerDown(weightTrack, { pointerId: 1, clientY: 100 });
    fireEvent.pointerMove(weightTrack, { pointerId: 1, clientY: 300 });
    fireEvent.pointerUp(weightTrack, { pointerId: 1, clientY: 300 });

    expect(weightSlider).toHaveAttribute('aria-valuetext', '+12.5 kg');
    fireEvent.change(repsSlider, { target: { value: '4' } }); // 5 reps
    await user.click(screen.getByRole('button', { name: /Lisää sarja \(Julie\)/i }));
    expect(await screen.findByText(/\+12\.5 kg × 5 toistoa/i)).toBeInTheDocument();

    // 4. Switch to Alakroppa -> Maastaveto -> minimum stop is 25 kg (index 0), top stop is 180 kg (index 62)
    const groupBar = screen.getByRole('group', { name: 'Liikeryhmä' });
    await user.click(within(groupBar).getByRole('button', { name: 'Alakroppa' }));
    await selectExerciseOption(user, 'Liike', 'Maastaveto');
    fireEvent.change(weightSlider, { target: { value: '0' } });
    expect(weightSlider).toHaveAttribute('aria-valuetext', '25 kg');
    fireEvent.change(weightSlider, { target: { value: '62' } });
    expect(weightSlider).toHaveAttribute('aria-valuetext', '180 kg');

    // Switch back to Yläkroppa -> Leuanveto -> smartly snaps back to Julie's last Pull-up set (+12.5 kg x 5 toistoa)
    await user.click(within(groupBar).getByRole('button', { name: 'Yläkroppa' }));
    await selectExerciseOption(user, 'Liike', 'Leuanveto');
    expect(weightSlider).toHaveAttribute('aria-valuetext', '+12.5 kg');
    expect(repsSlider).toHaveAttribute('aria-valuetext', '5 toistoa');

    const sets = store.getSnapshot().sets;
    expect(sets).toHaveLength(3);
    expect(sets[0]).toMatchObject({ pullupMode: 'assisted', weightKg: null, reps: 10 });
    expect(sets[1]).toMatchObject({ pullupMode: 'bodyweight', weightKg: null, reps: 7 });
    expect(sets[2]).toMatchObject({ pullupMode: 'weighted', weightKg: 12.5, reps: 5 });

    // Store strictly rejects negative pull-up weights
    await expect(
      store.addSet({
        sessionId: sets[0].sessionId,
        lifterId: 'lifter-julie',
        exerciseId: 'ex-pullups',
        pullupMode: 'weighted',
        weightKg: -15,
        reps: 8,
        loggedBy: 'lifter-julie',
      }),
    ).rejects.toThrow(/0 kg|negatiivisia/i);

    store.dispose();
  });

  it('auto-saves and finalizes unended sessions at 23:59 local time and displays sets in Historia', async () => {
    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-autosave-2359' });
    await store.initialize();

    const morningOfSession = new Date(2026, 10, 20, 18, 30, 0);
    const session = await store.createSession({
      createdBy: 'lifter-leevi',
      participantIds: ['lifter-leevi'],
      sessionDate: '2026-11-20',
      now: morningOfSession,
    });

    expect(session.expiresAt).toBe(computeSessionExpiryIso('2026-11-20'));
    const expiryLocal = new Date(session.expiresAt);
    expect(expiryLocal.getHours()).toBe(23);
    expect(expiryLocal.getMinutes()).toBe(59);

    await store.addSet({
      sessionId: session.id,
      lifterId: 'lifter-leevi',
      exerciseId: 'ex-deadlift',
      weightKg: 160,
      reps: 4,
      loggedBy: 'lifter-leevi',
    });

    // Before 23:59 (at 23:58), session remains active
    const sweptBefore = await store.sweepExpiredSessions(new Date(2026, 10, 20, 23, 58, 0));
    expect(sweptBefore).toBe(0);
    expect(store.getSnapshot().sessions[0].status).toBe('active');

    // Just after 23:59:59, sweep finalizes the session automatically without pressing Lopeta treeni
    const sweptAfter = await store.sweepExpiredSessions(new Date(2026, 10, 21, 0, 0, 1));
    expect(sweptAfter).toBe(1);
    expect(store.getSnapshot().sessions[0].status).toBe('completed');
    expect(store.getSnapshot().sessions[0].endedAt).toBe(session.expiresAt);

    // Open Historia tab, inspect the 2026-11-20 session, and test deleting old sessions with "Oletko varma?" confirmation
    localStorage.setItem('history-user', 'lifter-julie');
    render(<App store={store} mainUserStorageKey="history-user" />);

    // Idle Uusi treeni card must NOT show "valmista tänään" even if a session was completed today
    await act(async () => {
      const todayCompleted = await store.createSession({
        createdBy: 'lifter-julie',
        participantIds: ['lifter-julie'],
      });
      await store.endSession(todayCompleted.id);
    });
    expect(screen.queryByText(/valmista tänään/i)).not.toBeInTheDocument();

    await user.click(await screen.findByRole('tab', { name: /Historia/i }));

    const sessionCardButton = await screen.findByRole('button', { name: /2026-11-20/i });
    await user.click(sessionCardButton);
    expect(await screen.findByText(/160 kg × 4 toistoa/i)).toBeInTheDocument();

    // Delete the 2026-11-20 session via "Oletko varma?" confirmation
    const cardArticle = sessionCardButton.closest('article')!;
    await user.click(within(cardArticle).getByRole('button', { name: 'Poista treeni' }));
    expect(within(cardArticle).getByText(/Oletko varma\?/i)).toBeInTheDocument();

    // Cancel keeps the session
    await user.click(within(cardArticle).getByRole('button', { name: 'Peruuta' }));
    expect(within(cardArticle).queryByText(/Oletko varma\?/i)).not.toBeInTheDocument();

    // Confirm soft-deletes the session from Historia while preserving sets for admin restoration
    await user.click(within(cardArticle).getByRole('button', { name: 'Poista treeni' }));
    await user.click(within(cardArticle).getByRole('button', { name: 'Poista' }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /2026-11-20/i })).not.toBeInTheDocument();
    });
    expect(
      store.getSnapshot().sessions.find((s) => s.id === session.id)?.deletedAt,
    ).toBeTruthy();
    expect(store.getSnapshot().sets).toHaveLength(1);

    store.dispose();
  });

  it('requires Joel PIN (without Face ID) when switching to Joel and restricts user/exercise deletions to Joel only', async () => {
    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-admin-pin-only' });
    await store.initialize();

    render(<App store={store} mainUserStorageKey="admin-test-user" />);

    // First-visit onboarding: pick Julie (no PIN needed) and verify Face ID text is gone
    const onboarding = await screen.findByRole('dialog', { name: /kuka käyttää tätä puhelinta/i });
    expect(within(onboarding).queryByText(/Face ID/i)).not.toBeInTheDocument();
    await user.click(within(onboarding).getByRole('button', { name: /Julie/i }));
    expect(await screen.findByTestId('idle-hero-greeting')).toBeInTheDocument();

    // Navigate to Asetukset as Julie
    await user.click(screen.getByRole('tab', { name: /Asetukset/i }));
    expect(screen.queryByText(/Face ID/i)).not.toBeInTheDocument();

    // Julie CAN add a new user ("Alex") and a new exercise ("Pystypunnerrus")
    await user.type(screen.getByLabelText('Uuden käyttäjän nimi'), 'Alex');
    await user.click(screen.getByRole('button', { name: 'Lisää käyttäjä' }));
    expect(await screen.findByText(/Lisättiin Alex!/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText('Hallittavan uuden liikkeen nimi'), 'Pystypunnerrus');
    await user.click(
      within(screen.getByRole('group', { name: 'Hallittavan uuden liikkeen ryhmä' })).getByRole(
        'button',
        { name: 'Yläkroppa' },
      ),
    );
    await user.click(screen.getByRole('button', { name: 'Lisää liike' }));
    expect(await screen.findByText('Pystypunnerrus')).toBeInTheDocument();

    // Julie CANNOT see user delete or exercise remove buttons
    expect(screen.queryByRole('button', { name: /Poista käyttäjä Alex/i })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Poista liike Pystypunnerrus/i }),
    ).not.toBeInTheDocument();

    // Store-level enforcement also blocks non-admin deletions
    const alex = store.getSnapshot().lifters.find((l) => l.name === 'Alex')!;
    const ohp = store.getSnapshot().exercises.find((e) => e.name === 'Pystypunnerrus')!;
    await expect(store.deleteLifter(alex.id, 'lifter-julie')).rejects.toThrow(/Vain Joel/i);
    await expect(store.deleteExercise(ohp.id, 'lifter-julie')).rejects.toThrow(/Vain Joel/i);

    // Switch Main User to Joel -> prompts for PIN
    await user.click(screen.getByRole('button', { name: /Joel.*Vaatii 4-numeroisen PIN-koodin/i }));

    // Wrong PIN is rejected
    await enterJoelKeypadPin(user, ['1', '1', '1', '1']);
    expect(await screen.findByText(/Väärä PIN-koodi/i)).toBeInTheDocument();

    // Valid PIN unlocks Joel
    const validDigits = String(1290 * 2).split('');
    await enterJoelKeypadPin(user, validDigits);

    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: /vaihda käyttäjäksi joel/i }),
      ).not.toBeInTheDocument();
    });
    expect(screen.queryByText(/Face ID/i)).not.toBeInTheDocument();

    // As Joel, delete Alex and remove Pystypunnerrus (while Joel cannot delete himself)
    expect(screen.queryByRole('button', { name: /Poista käyttäjä Joel/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Poista käyttäjä Alex/i }));
    await user.click(screen.getByRole('button', { name: /Vahvista käyttäjän Alex poisto/i }));
    await waitFor(() => {
      expect(store.getSnapshot().lifters.some((l) => l.name === 'Alex')).toBe(false);
    });

    await user.click(screen.getByRole('button', { name: /Poista liike Pystypunnerrus/i }));
    await user.click(
      screen.getByRole('button', { name: /Vahvista liikkeen Pystypunnerrus poisto/i }),
    );
    await waitFor(() => {
      expect(store.getSnapshot().exercises.some((e) => e.name === 'Pystypunnerrus')).toBe(false);
    });

    store.dispose();
  });

  it('switches between Vaalea, Tumma, and Pinkki themes and displays concise Korostusväri label', async () => {
    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-themes' });
    await store.initialize();

    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      document.head.appendChild(meta);
    }
    const scheme = document.createElement('meta');
    scheme.name = 'color-scheme';
    document.head.appendChild(scheme);

    localStorage.setItem('theme-test-user', 'lifter-julie');
    render(<App store={store} mainUserStorageKey="theme-test-user" />);

    await user.click(await screen.findByRole('tab', { name: /Asetukset/i }));

    expect(screen.getByText('Korostusväri')).toBeInTheDocument();
    expect(
      screen.queryByText('Korostusväri (korttien reunukset ja tehosteet)'),
    ).not.toBeInTheDocument();

    const themeGroup = screen.getByRole('group', { name: /Väriteema/i });
    const accentGroup = screen.getByRole('group', { name: /Sovelluksen korostusväri/i });

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.getAttribute('data-accent')).toBe('neon-green');

    await user.click(within(accentGroup).getByRole('button', { name: /Turkoosi/i }));
    expect(document.documentElement.getAttribute('data-accent')).toBe('turquoise');

    await user.click(within(accentGroup).getByRole('button', { name: /Kirkkaanoranssi/i }));
    expect(document.documentElement.getAttribute('data-accent')).toBe('bright-orange');

    await user.click(within(themeGroup).getByRole('button', { name: /^Vaalea$/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(meta.getAttribute('content')).toBe('#f4f7fb');
    expect(scheme.content).toBe('light');

    const lightAccentGroup = screen.getByRole('group', { name: /Sovelluksen korostusväri/i });
    await user.click(within(lightAccentGroup).getByRole('button', { name: /Neonvihreä/i }));
    expect(document.documentElement.getAttribute('data-accent')).toBe('neon-green');

    await user.click(within(themeGroup).getByRole('button', { name: /^Pinkki$/i }));
    expect(
      within(themeGroup).queryByRole('button', { name: /Vaaleanpunainen/i }),
    ).not.toBeInTheDocument();
    expect(document.documentElement.getAttribute('data-theme')).toBe('pink');
    expect(meta.getAttribute('content')).toBe('#fff1f5');
    expect(scheme.content).toBe('light');
    expect(screen.queryByRole('group', { name: /Sovelluksen korostusväri/i })).toBeNull();
    await user.click(within(themeGroup).getByRole('button', { name: 'Tumma' }));
    expect(screen.getByRole('button', { name: 'Neonvihreä' })).toHaveAttribute('aria-pressed', 'true');
    expect(meta.getAttribute('content')).toBe('#090d16');
    expect(scheme.content).toBe('dark');

    scheme.remove();
    store.dispose();
  });

  it('tracks multi-user progression charts and personal records in the Kehitys tab', async () => {
    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-progress-tab' });
    await store.initialize();

    const s1 = await store.createSession({
      createdBy: 'lifter-joel',
      participantIds: ['lifter-joel', 'lifter-julie'],
      sessionDate: '2026-11-10',
      now: new Date(2026, 10, 10, 17, 0, 0),
    });
    await store.addSet({
      sessionId: s1.id,
      lifterId: 'lifter-joel',
      exerciseId: 'ex-bench-press',
      weightKg: 95,
      reps: 5,
      loggedBy: 'lifter-joel',
    });
    await store.addSet({
      sessionId: s1.id,
      lifterId: 'lifter-julie',
      exerciseId: 'ex-bench-press',
      weightKg: 52.5,
      reps: 6,
      loggedBy: 'lifter-julie',
    });
    await store.endSession(s1.id, new Date(2026, 10, 10, 18, 0, 0));

    localStorage.setItem('progress-test-user', 'lifter-julie');
    render(<App store={store} mainUserStorageKey="progress-test-user" />);

    await user.click(await screen.findByRole('tab', { name: /Kehitys/i }));

    expect(
      await screen.findByRole('img', { name: /Liikkeen Penkkipunnerrus kehityskaavio/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('95 kg')).toBeInTheDocument();
    expect(screen.getByText('52.5 kg')).toBeInTheDocument();

    store.dispose();
  });

  it('defaults sliders in a new session to each user’s last-session reps and weights', async () => {
    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-per-user-last-defaults' });
    await store.initialize();

    // Previous completed session from last week
    const prev = await store.createSession({
      createdBy: 'lifter-joel',
      participantIds: ['lifter-joel', 'lifter-julie'],
      sessionDate: '2026-11-17',
      now: new Date(2026, 10, 17, 17, 0, 0),
    });
    await store.addSet({
      sessionId: prev.id,
      lifterId: 'lifter-joel',
      exerciseId: 'ex-pullups',
      pullupMode: 'weighted',
      weightKg: 17.5,
      reps: 6,
      loggedBy: 'lifter-joel',
    });
    await store.addSet({
      sessionId: prev.id,
      lifterId: 'lifter-julie',
      exerciseId: 'ex-pullups',
      pullupMode: 'assisted',
      weightKg: null,
      reps: 11,
      loggedBy: 'lifter-joel',
    });
    await store.addSet({
      sessionId: prev.id,
      lifterId: 'lifter-joel',
      exerciseId: 'ex-bench-press',
      weightKg: 97.5,
      reps: 4,
      loggedBy: 'lifter-joel',
    });
    await store.addSet({
      sessionId: prev.id,
      lifterId: 'lifter-julie',
      exerciseId: 'ex-bench-press',
      weightKg: 52.5,
      reps: 9,
      loggedBy: 'lifter-julie',
    });
    await store.endSession(prev.id, new Date(2026, 10, 17, 18, 0, 0));

    // Start a brand-new session today with Joel + Julie
    localStorage.setItem('defaults-user', 'lifter-joel');
    render(<App store={store} mainUserStorageKey="defaults-user" />);

    await user.click(await screen.findByRole('button', { name: /Uusi treeni/i }));
    await user.click(screen.getByRole('button', { name: /Julie/i }));
    await user.click(screen.getByRole('button', { name: /Aloita treeni \(2\)/i }));

    const repsSlider = screen.getByRole('slider', { name: 'Toistot' });
    const weightSlider = screen.getByRole('slider', { name: 'Paino' });

    // New session starts on Penkkipunnerrus and immediately defaults to Joel's last Penkkipunnerrus (97.5 kg x 4)
    expect(screen.getByLabelText('Liike')).toHaveAttribute(
      'data-selected-exercise-id',
      'ex-bench-press',
    );
    expect(weightSlider).toHaveAttribute('aria-valuetext', '97.5 kg');
    expect(repsSlider).toHaveAttribute('aria-valuetext', '4 toistoa');

    // Selecting Leuanveto immediately defaults to Joel's last Leuanveto (+17.5 kg x 6)
    await selectExerciseOption(user, 'Liike', 'Leuanveto');
    expect(weightSlider).toHaveAttribute('aria-valuetext', '+17.5 kg');
    expect(repsSlider).toHaveAttribute('aria-valuetext', '6 toistoa');

    // Switch lifter to Julie -> immediately defaults to Julie's last Leuanveto (Kuminauha x 11)
    await user.click(screen.getByRole('button', { name: 'Julie' }));
    expect(weightSlider).toHaveAttribute('aria-valuetext', 'Kuminauha');
    expect(repsSlider).toHaveAttribute('aria-valuetext', '11 toistoa');

    // Switch exercise to Penkkipunnerrus -> defaults to Julie's last Penkkipunnerrus (52.5 kg x 9)
    await selectExerciseOption(user, 'Liike', 'Penkkipunnerrus');
    expect(weightSlider).toHaveAttribute('aria-valuetext', '52.5 kg');
    expect(repsSlider).toHaveAttribute('aria-valuetext', '9 toistoa');

    // Switch lifter back to Joel -> defaults to Joel's last Penkkipunnerrus (97.5 kg x 4)
    await user.click(screen.getByRole('button', { name: 'Joel' }));
    expect(weightSlider).toHaveAttribute('aria-valuetext', '97.5 kg');
    expect(repsSlider).toHaveAttribute('aria-valuetext', '4 toistoa');

    // Switch exercise to Vinopenkki käsipainoilla -> Weight slider label updates to "Paino (x2)"
    await selectExerciseOption(user, 'Liike', 'Vinopenkki käsipainoilla');
    expect(screen.getByRole('slider', { name: 'Paino (x2)' })).toBeInTheDocument();

    // Store enforces max 20 reps
    await expect(
      store.addSet({
        sessionId: store.getSnapshot().sessions[0].id,
        lifterId: 'lifter-joel',
        exerciseId: 'ex-bench-press',
        weightKg: 80,
        reps: 21,
        loggedBy: 'lifter-joel',
      }),
    ).rejects.toThrow(/1–20/);

    store.dispose();
  });

  it('allows idle non-participants to live-inspect Julie’s ongoing solo workout in Treeni (read-only) while keeping it out of Historia until ended', async () => {
    const user = userEvent.setup();
    const sharedStorageKey = 'test-live-inspect-idle';
    const channelName = 'test-live-inspect-idle-chan';

    const storeJulie = new LocalRealtimeStore({ storageKey: sharedStorageKey, channelName });
    const storeJoel = new LocalRealtimeStore({ storageKey: sharedStorageKey, channelName });
    await Promise.all([storeJulie.initialize(), storeJoel.initialize()]);

    // Julie starts an active solo workout and logs her first set
    const julieSession = await storeJulie.createSession({
      createdBy: 'lifter-julie',
      participantIds: ['lifter-julie'],
    });
    await storeJulie.addSet({
      sessionId: julieSession.id,
      lifterId: 'lifter-julie',
      exerciseId: 'ex-pullups',
      pullupMode: 'assisted',
      weightKg: null,
      reps: 10,
      loggedBy: 'lifter-julie',
    });

    // Render Joel's phone (idle in Treeni tab)
    localStorage.setItem('inspect-joel-user', 'lifter-joel');
    render(<App store={storeJoel} mainUserStorageKey="inspect-joel-user" />);

    // Joel still sees his own "Uusi treeni" button AND sees Julie's live workout expanded by default
    expect(await screen.findByRole('button', { name: /Uusi treeni/i })).toBeInTheDocument();

    const liveSection = screen.getByTestId('live-other-workouts-section');
    const toggleBtn = within(liveSection).getByRole('button', { name: /Käynnissä nyt/i });
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    expect(within(liveSection).getByText('LIVE')).toBeInTheDocument();
    expect(within(liveSection).getByText('Vain luku')).toBeInTheDocument();

    const julieCard = within(liveSection).getByTestId(`live-session-card-${julieSession.id}`);
    expect(within(julieCard).getAllByText('Julie').length).toBeGreaterThan(0);
    expect(within(julieCard).getByText(/Kuminauha × 10 toistoa/i)).toBeInTheDocument();

    // Read-only for workout sets: only reaction buttons exist inside Julie's inspected card, and no mutation controls anywhere
    for (const btn of within(julieCard).queryAllByRole('button')) {
      expect(btn).toHaveAttribute('aria-label', 'Lisää reaktio');
    }
    expect(screen.queryByRole('button', { name: /Lisää sarja/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Muokkaa/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Poista/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Lisää treenaaja/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Lopeta treeni/i })).not.toBeInTheDocument();

    // Julie logs a new set in real time -> appears live in Joel's read-only inspection view
    await act(async () => {
      await storeJulie.addSet({
        sessionId: julieSession.id,
        lifterId: 'lifter-julie',
        exerciseId: 'ex-bench-press',
        weightKg: 52.5,
        reps: 8,
        loggedBy: 'lifter-julie',
      });
    });

    expect(await within(julieCard).findByText(/52\.5 kg × 8 toistoa/i)).toBeInTheDocument();
    expect(within(julieCard).getByText('2 sarjaa')).toBeInTheDocument();

    // Ongoing session must NOT appear in Historia until ended
    await user.click(screen.getByRole('tab', { name: /Historia/i }));
    expect(await screen.findByText(/Ei vielä valmiita treenejä/i)).toBeInTheDocument();
    expect(screen.queryByText(/52\.5 kg × 8 toistoa/i)).not.toBeInTheDocument();

    // Once Julie ends her session, it moves to Historia and leaves Käynnissä nyt
    await act(async () => {
      await storeJulie.endSession(julieSession.id);
    });
    const completedCardBtn = await screen.findByRole('button', {
      name: new RegExp(julieSession.sessionDate),
    });
    await user.click(completedCardBtn);
    expect(await screen.findByText(/52\.5 kg × 8 toistoa/i)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Treeni/i }));
    expect(screen.queryByTestId('live-other-workouts-section')).not.toBeInTheDocument();

    storeJulie.dispose();
    storeJoel.dispose();
  });

  it('allows a user in their own active session to inspect another user’s ongoing workout (collapsed by default) without mixing sets or controls', async () => {
    const user = userEvent.setup();
    const sharedStorageKey = 'test-live-inspect-parallel';
    const channelName = 'test-live-inspect-parallel-chan';

    const storeJulie = new LocalRealtimeStore({ storageKey: sharedStorageKey, channelName });
    const storeLeevi = new LocalRealtimeStore({ storageKey: sharedStorageKey, channelName });
    await Promise.all([storeJulie.initialize(), storeLeevi.initialize()]);

    // Julie has her own active session
    const julieSession = await storeJulie.createSession({
      createdBy: 'lifter-julie',
      participantIds: ['lifter-julie'],
    });
    await storeJulie.addSet({
      sessionId: julieSession.id,
      lifterId: 'lifter-julie',
      exerciseId: 'ex-squat',
      weightKg: 75,
      reps: 6,
      loggedBy: 'lifter-julie',
    });

    // Leevi has his own separate active session on the same day
    const leeviSession = await storeLeevi.createSession({
      createdBy: 'lifter-leevi',
      participantIds: ['lifter-leevi'],
    });
    await storeLeevi.addSet({
      sessionId: leeviSession.id,
      lifterId: 'lifter-leevi',
      exerciseId: 'ex-deadlift',
      weightKg: 150,
      reps: 5,
      loggedBy: 'lifter-leevi',
    });

    localStorage.setItem('parallel-leevi-user', 'lifter-leevi');
    render(<App store={storeLeevi} mainUserStorageKey="parallel-leevi-user" />);

    // Leevi sees his own active session sets and controls, without Julie's sets mixed in
    expect(await screen.findByText(/150 kg × 5 toistoa/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Lisää sarja \(Leevi\)/i })).toBeInTheDocument();
    expect(screen.queryByText(/75 kg × 6 toistoa/i)).not.toBeInTheDocument();

    // Below Leevi's session feed, Käynnissä nyt is collapsed by default so it stays out of the way
    const liveSection = screen.getByTestId('live-other-workouts-section');
    const toggleBtn = within(liveSection).getByRole('button', { name: /Käynnissä nyt/i });
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');

    // Expanding Käynnissä nyt reveals Julie's ongoing workout in read-only mode
    await user.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');

    const julieCard = within(liveSection).getByTestId(`live-session-card-${julieSession.id}`);
    expect(within(julieCard).getByText(/75 kg × 6 toistoa/i)).toBeInTheDocument();
    expect(within(julieCard).queryByText(/150 kg × 5 toistoa/i)).not.toBeInTheDocument();
    for (const btn of within(julieCard).queryAllByRole('button')) {
      expect(btn).toHaveAttribute('aria-label', 'Lisää reaktio');
    }

    storeJulie.dispose();
    storeLeevi.dispose();
  });

  it('allows only Joel (admin) to view Poistetut treenit at the bottom of Asetukset (not in Historia) and restore sessions to Historia and Kehitys', async () => {
    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-admin-restore-session' });
    await store.initialize();

    // Create and finish a session with Bench Press PR for Julie
    const sess = await store.createSession({
      createdBy: 'lifter-julie',
      participantIds: ['lifter-julie'],
      sessionDate: '2026-11-18',
      now: new Date(2026, 10, 18, 17, 0, 0),
    });
    await store.addSet({
      sessionId: sess.id,
      lifterId: 'lifter-julie',
      exerciseId: 'ex-bench-press',
      weightKg: 57.5,
      reps: 6,
      loggedBy: 'lifter-julie',
    });
    await store.endSession(sess.id, new Date(2026, 10, 18, 18, 0, 0));

    localStorage.setItem('restore-test-user', 'lifter-julie');
    render(<App store={store} mainUserStorageKey="restore-test-user" />);

    // Verify PR appears in Kehitys before deletion
    await user.click(await screen.findByRole('tab', { name: /Kehitys/i }));
    expect(await screen.findByText('57.5 kg')).toBeInTheDocument();

    // Delete the session from Historia as Julie
    await user.click(screen.getByRole('tab', { name: /Historia/i }));
    const sessionBtn = await screen.findByRole('button', { name: /2026-11-18/i });
    const cardArticle = sessionBtn.closest('article')!;
    await user.click(within(cardArticle).getByRole('button', { name: 'Poista treeni' }));
    expect(
      within(cardArticle).getByText(/Oletko varma\? Poistetaanko treeni historiasta\?/i),
    ).toBeInTheDocument();
    await user.click(within(cardArticle).getByRole('button', { name: 'Poista' }));

    // Session disappears from Historia AND from Kehitys
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /2026-11-18/i })).not.toBeInTheDocument();
    });
    expect(screen.queryByTestId('deleted-sessions-section')).not.toBeInTheDocument();
    await expect(store.restoreSession(sess.id, 'lifter-julie')).rejects.toThrow(/Vain Joel/i);

    await user.click(screen.getByRole('tab', { name: /Kehitys/i }));
    expect(screen.queryByText('57.5 kg')).not.toBeInTheDocument();

    // Non-admin Julie also does NOT see Poistetut treenit in Asetukset
    await user.click(screen.getByRole('tab', { name: /Asetukset/i }));
    expect(screen.queryByTestId('deleted-sessions-section')).not.toBeInTheDocument();

    // Switch to Joel (admin) via PIN
    await user.click(screen.getByRole('button', { name: /Joel.*Vaatii 4-numeroisen PIN-koodin/i }));
    await enterJoelKeypadPin(user, String(1290 * 2).split(''));
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: /vaihda käyttäjäksi joel/i }),
      ).not.toBeInTheDocument();
    });

    // Even as Joel, Poistetut treenit is NOT shown in Historia
    await user.click(screen.getByRole('tab', { name: /Historia/i }));
    expect(screen.queryByTestId('deleted-sessions-section')).not.toBeInTheDocument();

    // In Asetukset, Poistetut treenit dropdown starts collapsed by default so deleted sessions stay hidden until opened
    await user.click(screen.getByRole('tab', { name: /Asetukset/i }));
    const deletedSection = await screen.findByTestId('deleted-sessions-section');
    const dropdownToggle = within(deletedSection).getByRole('button', {
      name: /Poistetut treenit/i,
    });
    expect(dropdownToggle).toHaveAttribute('aria-expanded', 'false');
    expect(
      within(deletedSection).queryByTestId(`deleted-session-card-${sess.id}`),
    ).not.toBeInTheDocument();
    expect(within(deletedSection).queryByText('2026-11-18')).not.toBeInTheDocument();

    // Expanding the Poistetut treenit dropdown reveals the deleted session and Palauta button
    await user.click(dropdownToggle);
    expect(dropdownToggle).toHaveAttribute('aria-expanded', 'true');

    const deletedCard = within(deletedSection).getByTestId(`deleted-session-card-${sess.id}`);
    expect(within(deletedCard).getByText('2026-11-18')).toBeInTheDocument();
    expect(within(deletedCard).getByText('1 sarja')).toBeInTheDocument();

    await user.click(
      within(deletedCard).getByRole('button', { name: /Palauta treeni 2026-11-18/i }),
    );
    expect(await screen.findByText(/Palautettiin treeni 2026-11-18!/i)).toBeInTheDocument();
    expect(within(deletedSection).getByText('Ei poistettuja treenejä.')).toBeInTheDocument();

    // Restored session + its set are back in Historia and Kehitys
    await user.click(screen.getByRole('tab', { name: /Historia/i }));
    const restoredBtn = await screen.findByRole('button', { name: /2026-11-18/i });
    await user.click(restoredBtn);
    expect(await screen.findByText(/57\.5 kg × 6 toistoa/i)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Kehitys/i }));
    expect(await screen.findByText('57.5 kg')).toBeInTheDocument();

    store.dispose();
  });

  it('allows only Joel (admin) to rename exercises and applies the new name across Asetukset, Treeni, and Historia', async () => {
    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-admin-rename-exercise' });
    await store.initialize();

    const bulgarian = await store.addExercise({
      name: 'Bulgarialainen kyykky',
      category: 'dumbbell',
    });

    // Log a historical session with Bulgarialainen kyykky
    const pastSess = await store.createSession({
      createdBy: 'lifter-julie',
      participantIds: ['lifter-julie'],
      sessionDate: '2026-11-19',
      now: new Date(2026, 10, 19, 17, 0, 0),
    });
    await store.addSet({
      sessionId: pastSess.id,
      lifterId: 'lifter-julie',
      exerciseId: bulgarian.id,
      weightKg: 16,
      reps: 10,
      loggedBy: 'lifter-julie',
    });
    await store.endSession(pastSess.id, new Date(2026, 10, 19, 18, 0, 0));

    // Also start an active session for Joel with Bulgarialainen kyykky
    const liveSess = await store.createSession({
      createdBy: 'lifter-joel',
      participantIds: ['lifter-joel'],
    });
    await store.addSet({
      sessionId: liveSess.id,
      lifterId: 'lifter-joel',
      exerciseId: bulgarian.id,
      weightKg: 24,
      reps: 8,
      loggedBy: 'lifter-joel',
    });

    localStorage.setItem('rename-test-user', 'lifter-julie');
    render(<App store={store} mainUserStorageKey="rename-test-user" />);

    // Non-admin Julie cannot see rename buttons or rename via store
    await user.click(await screen.findByRole('tab', { name: /Asetukset/i }));
    expect(
      screen.queryByRole('button', { name: /Muokkaa liikkeen Bulgarialainen kyykky nimeä/i }),
    ).not.toBeInTheDocument();
    await expect(
      store.renameExercise(bulgarian.id, 'Bulgarialainen kyykky (kp)', 'lifter-julie'),
    ).rejects.toThrow(/Vain Joel/i);

    // Switch to Joel (admin)
    await user.click(screen.getByRole('button', { name: /Joel.*Vaatii 4-numeroisen PIN-koodin/i }));
    await enterJoelKeypadPin(user, String(1290 * 2).split(''));
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: /vaihda käyttäjäksi joel/i }),
      ).not.toBeInTheDocument();
    });

    // Click rename pencil for Bulgarialainen kyykky
    await user.click(
      screen.getByRole('button', { name: /Muokkaa liikkeen Bulgarialainen kyykky nimeä/i }),
    );
    const renameInput = screen.getByLabelText(/Uusi nimi liikkeelle Bulgarialainen kyykky/i);

    // Rejects duplicate name (e.g. "Kyykky")
    await user.clear(renameInput);
    await user.type(renameInput, 'Kyykky');
    await user.click(
      screen.getByRole('button', { name: /Tallenna liikkeen Bulgarialainen kyykky nimi/i }),
    );
    expect(await screen.findByText(/Liike "Kyykky" on jo olemassa/i)).toBeInTheDocument();

    // Save valid new name: "Bulgarialainen kyykky (kp)"
    await user.clear(renameInput);
    await user.type(renameInput, 'Bulgarialainen kyykky (kp)');
    await user.click(
      screen.getByRole('button', { name: /Tallenna liikkeen Bulgarialainen kyykky nimi/i }),
    );

    expect(
      await screen.findByText(/Liikkeen nimi päivitetty: Bulgarialainen kyykky \(kp\)/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Bulgarialainen kyykky (kp)')).toBeInTheDocument();

    // Verify active session in Treeni shows the updated exercise name
    await user.click(screen.getByRole('tab', { name: /Treeni/i }));
    expect(await screen.findByRole('heading', { name: 'Bulgarialainen kyykky (kp)' })).toBeInTheDocument();

    // Verify historical session in Historia also shows "Bulgarialainen kyykky (kp)"
    await user.click(screen.getByRole('tab', { name: /Historia/i }));
    const historyCardBtn = await screen.findByRole('button', { name: /2026-11-19/i });
    expect(historyCardBtn).toHaveTextContent('Bulgarialainen kyykky (kp)');
    await user.click(historyCardBtn);
    expect(
      await screen.findByRole('heading', { name: 'Bulgarialainen kyykky (kp)' }),
    ).toBeInTheDocument();

    store.dispose();
  });

  it('supports Käsipaino (x1) vs Käsipaino (x2), migrates Yliveto to Käsipaino (x1) with Paino title, and shows 1RM calculation info in Kehitys', async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      'test-yliveto-migration',
      JSON.stringify({
        migratedV2: true,
        lifters: [
          { id: 'lifter-julie', name: 'Julie', avatarColor: '#ec4899', isAdmin: false, createdAt: '2026-01-01T00:00:00Z' },
          { id: 'lifter-joel', name: 'Joel', avatarColor: '#10b981', isAdmin: true, createdAt: '2026-01-01T00:00:01Z' },
        ],
        exercises: [
          ...STARTER_EXERCISES,
          {
            id: 'ex-yliveto',
            name: 'Yliveto',
            category: 'dumbbell',
            isBuiltin: false,
            sortOrder: 6,
            createdAt: '2026-11-20T00:00:00Z',
          },
        ],
        sessions: [],
        sets: [],
      }),
    );

    const store = new LocalRealtimeStore({ storageKey: 'test-yliveto-migration' });
    await store.initialize();

    const yliveto = store.getSnapshot().exercises.find((e) => e.name === 'Yliveto')!;
    expect(yliveto.category).toBe('dumbbell_single');

    localStorage.setItem('yliveto-user', 'lifter-julie');
    render(<App store={store} mainUserStorageKey="yliveto-user" />);

    await user.click(await screen.findByRole('button', { name: /Uusi treeni/i }));
    await user.click(screen.getByRole('button', { name: /Aloita treeni/i }));

    // Vinopenkki käsipainoilla (Käsipaino x2) shows "Paino (x2)"
    await selectExerciseOption(user, 'Liike', 'Vinopenkki käsipainoilla');
    expect(screen.getByRole('slider', { name: 'Paino (x2)' })).toBeInTheDocument();

    // Yliveto (migrated to Käsipaino x1) shows "Paino" (NOT "Paino (x2)") and starts from 1 kg stop
    await selectExerciseOption(user, 'Liike', 'Yliveto');
    expect(screen.queryByRole('slider', { name: 'Paino (x2)' })).not.toBeInTheDocument();
    const weightSlider = screen.getByRole('slider', { name: 'Paino' });
    fireEvent.change(weightSlider, { target: { value: '0' } });
    expect(weightSlider).toHaveAttribute('aria-valuetext', '1 kg');
    fireEvent.change(weightSlider, { target: { value: '11' } }); // 14 kg
    expect(weightSlider).toHaveAttribute('aria-valuetext', '14 kg');

    await user.click(screen.getByRole('button', { name: /Lisää sarja \(Julie\)/i }));
    expect(await screen.findByText(/^14 kg × \d+ toistoa$/i)).toBeInTheDocument();

    // Verify exercise creation options in Asetukset show both Käsipaino (x2) and Käsipaino (x1)
    await user.click(screen.getByRole('tab', { name: /Asetukset/i }));
    const categorySelect = screen.getByLabelText('Hallittavan uuden liikkeen kategoria');
    expect(
      within(categorySelect).getByRole('option', { name: /Käsipaino \(x2\)/i }),
    ).toBeInTheDocument();
    expect(
      within(categorySelect).getByRole('option', { name: /Käsipaino \(x1\)/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Yläkroppa · Käsipaino \(x1\) \(kg\)/i)).toBeInTheDocument();

    // Verify "Miten Arvioitu 1RM lasketaan?" dropdown in Kehitys tab
    await user.click(screen.getByRole('tab', { name: /Kehitys/i }));
    expect(screen.queryByTestId('e1rm-info-dropdown')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Arvioitu 1RM/i }));
    const infoContainer = await screen.findByTestId('e1rm-info-dropdown');
    const infoBtn = within(infoContainer).getByRole('button', {
      name: /Miten Arvioitu 1RM lasketaan\?/i,
    });
    expect(infoBtn).toHaveAttribute('aria-expanded', 'false');

    await user.click(infoBtn);
    expect(infoBtn).toHaveAttribute('aria-expanded', 'true');
    expect(
      within(infoContainer).getByText(/Arvioitu 1RM = paino × \(1 \+ toistot \/ 30\)/i),
    ).toBeInTheDocument();

    store.dispose();
  });

  it('auto-collapses previous exercises on logging the next exercise, shows a 1-second toast, and preserves exercise/reps/weight across tab switches', async () => {
    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-collapse-toast-persist' });
    await store.initialize();

    localStorage.setItem('ux-flow-user', 'lifter-julie');
    render(<App store={store} mainUserStorageKey="ux-flow-user" />);

    await user.click(await screen.findByRole('button', { name: /Uusi treeni/i }));
    await user.click(screen.getByRole('button', { name: /Aloita treeni/i }));

    // 1. Select Penkkipunnerrus and log a set -> shows 1-second confirmation toast & expanded group
    await selectExerciseOption(user, 'Liike', 'Penkkipunnerrus');
    await user.click(screen.getByRole('button', { name: /Lisää sarja \(Julie\)/i }));

    expect(await screen.findByTestId('set-added-toast')).toHaveTextContent(/Sarja lisätty!/i);

    const benchGroup = screen.getByTestId('session-exercise-group-ex-bench-press');
    const benchToggle = within(benchGroup).getByRole('button', { name: /Penkkipunnerrus/i });
    expect(benchToggle).toHaveAttribute('aria-expanded', 'true');
    expect(within(benchGroup).getByText(/60 kg × 6 toistoa/i)).toBeInTheDocument();

    // Toast automatically disappears after ~1 second
    await waitFor(
      () => {
        expect(screen.queryByTestId('set-added-toast')).not.toBeInTheDocument();
      },
      { timeout: 1600 },
    );

    // 2. Switch to Alakroppa -> Kyykky and mark its first set -> Penkkipunnerrus collapses into a dropdown, Kyykky expands
    await user.click(
      within(screen.getByRole('group', { name: 'Liikeryhmä' })).getByRole('button', {
        name: 'Alakroppa',
      }),
    );
    await selectExerciseOption(user, 'Liike', 'Kyykky');
    await user.click(screen.getByRole('button', { name: /Lisää sarja \(Julie\)/i }));

    const squatGroup = await screen.findByTestId('session-exercise-group-ex-squat');
    const squatToggle = within(squatGroup).getByRole('button', { name: /Kyykky/i });
    expect(squatToggle).toHaveAttribute('aria-expanded', 'true');
    expect(benchToggle).toHaveAttribute('aria-expanded', 'false');
    expect(within(benchGroup).queryByText(/60 kg × 6 toistoa/i)).not.toBeInTheDocument();

    // Clicking the collapsed Penkkipunnerrus dropdown makes its sets viewable again
    await user.click(benchToggle);
    expect(benchToggle).toHaveAttribute('aria-expanded', 'true');
    expect(within(benchGroup).getByText(/60 kg × 6 toistoa/i)).toBeInTheDocument();

    // 3. Select Maastaveto and customize Toistot (12) & Paino (95 kg -> index 28), then switch Treeni -> Historia -> Treeni
    await selectExerciseOption(user, 'Liike', 'Maastaveto');
    fireEvent.change(screen.getByRole('slider', { name: 'Toistot' }), {
      target: { value: '11' }, // 12 toistoa
    });
    fireEvent.change(screen.getByRole('slider', { name: 'Paino' }), {
      target: { value: '28' }, // 25 + 28 * 2.5 = 95 kg
    });

    expect(screen.getByRole('slider', { name: 'Toistot' })).toHaveAttribute(
      'aria-valuetext',
      '12 toistoa',
    );
    expect(screen.getByRole('slider', { name: 'Paino' })).toHaveAttribute(
      'aria-valuetext',
      '95 kg',
    );

    await user.click(screen.getByRole('tab', { name: /Historia/i }));
    expect(await screen.findByText(/Aiemmat treenit/i)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Treeni/i }));
    expect(await screen.findByLabelText('Liike')).toHaveAttribute(
      'data-selected-exercise-id',
      'ex-deadlift',
    );
    expect(screen.getByRole('slider', { name: 'Toistot' })).toHaveAttribute(
      'aria-valuetext',
      '12 toistoa',
    );
    expect(screen.getByRole('slider', { name: 'Paino' })).toHaveAttribute(
      'aria-valuetext',
      '95 kg',
    );

    store.dispose();
  });

  it('preserves historical data when Joel soft-deletes a user or exercise and restores it automatically when re-added', async () => {
    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-soft-delete-restore-entities' });
    await store.initialize();

    const sami = await store.addLifter({ name: 'Sami', avatarColor: '#06b6d4' });
    const kulmasoutu = await store.addExercise({ name: 'Kulmasoutu', category: 'barbell' });

    const sess = await store.createSession({
      createdBy: sami.id,
      participantIds: [sami.id, 'lifter-julie'],
      sessionDate: '2026-11-15',
      now: new Date(2026, 10, 15, 16, 0, 0),
    });
    await store.addSet({
      sessionId: sess.id,
      lifterId: sami.id,
      exerciseId: 'ex-bench-press',
      weightKg: 102.5,
      reps: 5,
      loggedBy: sami.id,
    });
    await store.addSet({
      sessionId: sess.id,
      lifterId: 'lifter-julie',
      exerciseId: kulmasoutu.id,
      weightKg: 45,
      reps: 8,
      loggedBy: 'lifter-julie',
    });
    await store.endSession(sess.id, new Date(2026, 10, 15, 17, 0, 0));

    // Joel accidentally deletes both Sami and Kulmasoutu
    await store.deleteLifter(sami.id, 'lifter-joel');
    await store.deleteExercise(kulmasoutu.id, 'lifter-joel');

    expect(store.getSnapshot().lifters.some((l) => l.name === 'Sami')).toBe(false);
    expect(store.getSnapshot().exercises.some((e) => e.name === 'Kulmasoutu')).toBe(false);
    expect(store.getSnapshot().sets).toHaveLength(0);

    // Adding an exercise with the SAME name ("Kulmasoutu") but a DIFFERENT weight type ('dumbbell_single') creates a new exercise without restoring barbell sets
    const kulmasoutuSingleDb = await store.addExercise({
      name: 'Kulmasoutu',
      category: 'dumbbell_single',
    });
    expect(kulmasoutuSingleDb.id).not.toBe(kulmasoutu.id);
    expect(store.getSnapshot().sets).toHaveLength(0);
    await store.deleteExercise(kulmasoutuSingleDb.id, 'lifter-joel');

    // Re-adding Sami (same name) and Kulmasoutu with its original weight type ('barbell') restores their original IDs and all historical sets!
    localStorage.setItem('restore-entities-user', 'lifter-julie');
    render(<App store={store} mainUserStorageKey="restore-entities-user" />);

    await user.click(await screen.findByRole('tab', { name: /Asetukset/i }));
    await user.type(screen.getByLabelText('Uuden käyttäjän nimi'), 'sami');
    await user.click(screen.getByRole('button', { name: 'Lisää käyttäjä' }));

    await user.selectOptions(
      screen.getByLabelText('Hallittavan uuden liikkeen kategoria'),
      'barbell',
    );
    await user.type(screen.getByLabelText('Hallittavan uuden liikkeen nimi'), 'Kulmasoutu');
    await user.click(
      within(screen.getByRole('group', { name: 'Hallittavan uuden liikkeen ryhmä' })).getByRole(
        'button',
        { name: 'Yläkroppa' },
      ),
    );
    await user.click(screen.getByRole('button', { name: 'Lisää liike' }));

    await waitFor(() => {
      expect(store.getSnapshot().sets).toHaveLength(2);
    });
    expect(store.getSnapshot().lifters.find((l) => l.id === sami.id)).toBeTruthy();
    expect(store.getSnapshot().exercises.find((e) => e.id === kulmasoutu.id)).toBeTruthy();

    // Open Historia and verify both Sami's Bench Press and Julie's Kulmasoutu sets are back
    await user.click(screen.getByRole('tab', { name: /Historia/i }));
    const histCard = await screen.findByRole('button', { name: /2026-11-15/i });
    await user.click(histCard);
    expect(await screen.findByText(/102\.5 kg × 5 toistoa/i)).toBeInTheDocument();
    expect(screen.getByText(/45 kg × 8 toistoa/i)).toBeInTheDocument();

    store.dispose();
  });

  it('keeps e1RM progression non-decreasing (running best) across workouts and time windows while preserving raw topWeight', async () => {
    const store = new LocalRealtimeStore({ storageKey: 'test-running-best-e1rm' });
    await store.initialize();

    // Session 1 (45 days ago): 60 kg × 6 -> e1RM = 72 kg
    const s1 = await store.createSession({
      createdBy: 'lifter-julie',
      participantIds: ['lifter-julie'],
      sessionDate: '2026-10-15',
      now: new Date(2026, 9, 15, 18, 0, 0),
    });
    await store.addSet({
      sessionId: s1.id,
      lifterId: 'lifter-julie',
      exerciseId: 'ex-bench-press',
      weightKg: 60,
      reps: 6,
      loggedBy: 'lifter-julie',
    });
    await store.endSession(s1.id, new Date(2026, 9, 15, 19, 0, 0));

    // Session 2 (10 days ago): 55 kg × 5 -> raw e1RM = 64.2 kg (lower than 72 kg)
    const s2 = await store.createSession({
      createdBy: 'lifter-julie',
      participantIds: ['lifter-julie'],
      sessionDate: '2026-11-20',
      now: new Date(2026, 10, 20, 18, 0, 0),
    });
    await store.addSet({
      sessionId: s2.id,
      lifterId: 'lifter-julie',
      exerciseId: 'ex-bench-press',
      weightKg: 55,
      reps: 5,
      loggedBy: 'lifter-julie',
    });
    await store.endSession(s2.id, new Date(2026, 10, 20, 19, 0, 0));

    // Session 3 (2 days ago): 65 kg × 4 -> e1RM = 73.7 kg (new best!)
    const s3 = await store.createSession({
      createdBy: 'lifter-julie',
      participantIds: ['lifter-julie'],
      sessionDate: '2026-11-28',
      now: new Date(2026, 10, 28, 18, 0, 0),
    });
    await store.addSet({
      sessionId: s3.id,
      lifterId: 'lifter-julie',
      exerciseId: 'ex-bench-press',
      weightKg: 65,
      reps: 4,
      loggedBy: 'lifter-julie',
    });
    await store.endSession(s3.id, new Date(2026, 10, 28, 19, 0, 0));

    const snap = store.getSnapshot();
    const bench = snap.exercises.find((e) => e.id === 'ex-bench-press')!;
    const refNow = new Date(2026, 11, 1, 12, 0, 0);

    // 1. All-time e1RM: 72 -> 72 (carried from 2026-10-15, raw 64.2) -> 73.7
    const e1rmAll = computeProgressionByLifter({
      sessions: snap.sessions,
      sets: snap.sets,
      exercise: bench,
      lifterIds: ['lifter-julie'],
      weightedMetric: 'e1rm',
      timeRange: 'all',
      now: refNow,
    });
    const ptsAll = e1rmAll.seriesByLifter['lifter-julie'];
    expect(ptsAll).toHaveLength(3);
    expect(ptsAll[0]).toMatchObject({ sessionDate: '2026-10-15', value: 72, rawValue: 72 });
    expect(ptsAll[0].carriedFromDate).toBeUndefined();
    expect(ptsAll[1]).toMatchObject({
      sessionDate: '2026-11-20',
      value: 72,
      rawValue: 64.2,
      carriedFromDate: '2026-10-15',
    });
    expect(ptsAll[2]).toMatchObject({ sessionDate: '2026-11-28', value: 73.7, rawValue: 73.7 });
    expect(ptsAll[2].carriedFromDate).toBeUndefined();

    // 2. 1-month window still carries forward the 72 kg e1RM from >30 days ago on 2026-11-20
    const e1rm1m = computeProgressionByLifter({
      sessions: snap.sessions,
      sets: snap.sets,
      exercise: bench,
      lifterIds: ['lifter-julie'],
      weightedMetric: 'e1rm',
      timeRange: '1m',
      now: refNow,
    });
    const pts1m = e1rm1m.seriesByLifter['lifter-julie'];
    expect(pts1m.map((p) => p.sessionDate)).toEqual(['2026-11-20', '2026-11-28']);
    expect(pts1m[0].value).toBe(72);
    expect(pts1m[1].value).toBe(73.7);

    // 3. topWeight remains per-session actual max weight (not cumulative)
    const topAll = computeProgressionByLifter({
      sessions: snap.sessions,
      sets: snap.sets,
      exercise: bench,
      lifterIds: ['lifter-julie'],
      weightedMetric: 'topWeight',
      timeRange: 'all',
      now: refNow,
    });
    expect(topAll.seriesByLifter['lifter-julie'].map((p) => p.value)).toEqual([60, 55, 65]);

    store.dispose();
  });

  it('keeps the selected day and expanded sets in Oma näkymä when inspecting an exercise trend', async () => {
    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-lifter-insights-view' });
    await store.initialize();

    const todayStr = formatLocalDate(new Date());
    const s = await store.createSession({
      createdBy: 'lifter-julie',
      participantIds: ['lifter-julie'],
      sessionDate: todayStr,
    });
    await store.addSet({
      sessionId: s.id,
      lifterId: 'lifter-julie',
      exerciseId: 'ex-squat',
      weightKg: 80,
      reps: 5,
      loggedBy: 'lifter-julie',
    });
    await store.addSet({
      sessionId: s.id,
      lifterId: 'lifter-julie',
      exerciseId: 'ex-bench-press',
      weightKg: 50,
      reps: 8,
      loggedBy: 'lifter-julie',
    });
    await store.endSession(s.id);

    // Verify focus classification rules (>75% single group, >30% both upper & lower -> full_body)
    expect(classifyWorkoutDayFocus({ upper: 4, lower: 1, core: 0 })).toBe('upper');
    expect(classifyWorkoutDayFocus({ upper: 0, lower: 4, core: 1 })).toBe('lower');
    expect(classifyWorkoutDayFocus({ upper: 1, lower: 0, core: 4 })).toBe('core');
    expect(classifyWorkoutDayFocus({ upper: 2, lower: 2, core: 1 })).toBe('full_body');
    expect(classifyWorkoutDayFocus({ upper: 0, lower: 0, core: 0 })).toBe('none');

    // Verify pure computation (4-week calendar: current week + 3 previous weeks)
    const snap = store.getSnapshot();
    const insights = computeLifterInsights({
      sessions: snap.sessions,
      sets: snap.sets,
      exercises: snap.exercises,
      lifterId: 'lifter-julie',
    });
    expect(insights.totalSessions).toBe(1);
    expect(insights.totalSets).toBe(2);
    expect(insights.currentWeekStreak).toBe(1);
    expect(insights.heatmapWeeks).toHaveLength(4);
    expect(insights.heatmapWeeks.every((w) => w.days.length === 7)).toBe(true);
    expect(insights.bodyGroupTotals.upper).toBe(1);
    expect(insights.bodyGroupTotals.lower).toBe(1);
    expect(insights.exerciseSparklines).toHaveLength(2);

    localStorage.setItem('insights-main-user', 'lifter-julie');
    render(<App store={store} mainUserStorageKey="insights-main-user" />);

    await user.click(await screen.findByRole('tab', { name: /Kehitys/i }));

    // Switch to Oma näkymä
    await user.click(screen.getByRole('button', { name: /Oma näkymä/i }));
    const calendar = await screen.findByTestId('consistency-heatmap');
    expect(calendar).toBeInTheDocument();
    expect(
      within(calendar).getByRole('heading', { name: 'Treeniaktiivisuus' }),
    ).toBeInTheDocument();
    expect(within(calendar).getByText('Ma')).toBeInTheDocument();
    expect(within(calendar).getByText('Su')).toBeInTheDocument();
    // Day cells show only day numbers (no month suffix like "1.12.")
    const calendarDayButtons = within(calendar).getAllByRole('button');
    for (const btn of calendarDayButtons) {
      expect(btn.textContent?.trim()).toMatch(/^\d{1,2}$/);
    }
    expect(screen.getByTestId('body-group-chart')).toBeInTheDocument();
    const sparklinesWidget = screen.getByTestId('exercise-sparklines');
    expect(sparklinesWidget).toBeInTheDocument();
    expect(
      within(sparklinesWidget).getByRole('heading', {
        name: 'Liikkeiden trendit (Arvioitu 1RM)',
      }),
    ).toBeInTheDocument();

    // Tap today's cell in the calendar -> classified as Koko kroppa (50% upper, 50% lower)
    const todayCell = within(calendar).getByRole('button', {
      name: new RegExp(`${todayStr}: Koko kroppa, 2 sarjaa`),
    });
    expect(todayCell).toHaveAttribute('data-focus', 'full_body');
    await user.click(todayCell);
    const dayDetail = await screen.findByTestId('heatmap-day-detail');
    expect(within(dayDetail).getByText(/Koko kroppa/i)).toBeInTheDocument();
    expect(within(dayDetail).getByText(/2 sarjaa/i)).toBeInTheDocument();
    expect(within(dayDetail).getByText(/Kyykky/i)).toBeInTheDocument();

    const squat = within(dayDetail).getByRole('button', { name: /Kyykky/ });
    expect(squat).toHaveAttribute('aria-expanded', 'false');
    await user.click(squat);
    expect(within(dayDetail).getByText('80 kg × 5 toistoa')).toBeVisible();
    expect(within(dayDetail).queryByText('50 kg × 8 toistoa')).toBeNull();
    await user.click(within(dayDetail).getByRole('button', { name: /Penkkipunnerrus/ }));
    expect(within(dayDetail).getByText('50 kg × 8 toistoa')).toBeVisible();

    const sparklinesSection = screen.getByTestId('exercise-sparklines');
    await user.click(within(sparklinesSection).getByRole('button', { name: /Kyykky/i }));
    const chart = await screen.findByRole('dialog', { name: /Julie.*Kyykky/ });
    expect(within(chart).getByRole('img', { name: /Kyykky/ })).toBeVisible();
    await user.click(within(chart).getByRole('button', { name: /Julie.*93\.3 kg/ }));
    expect(within(chart).getByTestId('chart-point-tooltip')).toHaveTextContent('80 kg × 5');
    await user.click(within(chart).getByRole('button', { name: /Sulje/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(todayCell).toHaveAttribute('aria-pressed', 'true');
    expect(squat).toHaveAttribute('aria-expanded', 'true');
    expect(within(dayDetail).getByText('80 kg × 5 toistoa')).toBeVisible();
    expect(within(dayDetail).getByText('50 kg × 8 toistoa')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Oma näkymä' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // The crew view keeps its original exercise and metric.
    await user.click(screen.getByRole('button', { name: 'Porukka' }));
    expect(await screen.findByLabelText('Kehityksen liike')).toHaveAttribute(
      'data-selected-exercise-id',
      'ex-bench-press',
    );
    expect(
      within(screen.getByRole('group', { name: 'Kehitysmittari' })).getByRole('button', {
        name: /Maksimipaino/i,
      }),
    ).toHaveAttribute('aria-pressed', 'true');

    store.dispose();
  });

  it('shows only the chosen lifter’s running record and actual daily best across multiple sessions', async () => {
    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-personal-trend' });
    await store.initialize();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const today = formatLocalDate();
    const logBench = async (sessionDate: string, load: number) => {
      const session = await store.createSession({
        createdBy: 'lifter-julie',
        participantIds: ['lifter-julie', 'lifter-leevi'],
        sessionDate,
      });
      for (const lifterId of session.participantIds) {
        await store.addSet({
          sessionId: session.id,
          lifterId,
          exerciseId: 'ex-bench-press',
          weightKg: lifterId === 'lifter-leevi' ? load : 95,
          reps: 6,
          loggedBy: 'lifter-julie',
        });
      }
      await store.endSession(session.id);
      return session.id;
    };
    await logBench(formatLocalDate(yesterday), 60);
    await logBench(today, 50);
    const second = await logBench(today, 45);
    localStorage.setItem('trend-user', 'lifter-julie');
    render(<App store={store} mainUserStorageKey="trend-user" />);
    await user.click(await screen.findByRole('tab', { name: 'Kehitys' }));
    await user.click(screen.getByRole('button', { name: 'Oma näkymä' }));
    const picker = () => within(screen.getByRole('group', { name: 'Valitse treenaaja' }));
    await user.click(picker().getByRole('button', { name: 'Leevi' }));
    await user.click(screen.getByRole('button', { name: new RegExp(`^${today}:`) }));
    const day = screen.getByTestId('heatmap-day-detail');
    await user.click(within(day).getByRole('button', { name: /Penkkipunnerrus/ }));
    expect(within(day).getByText('50 kg × 6 toistoa')).toBeVisible();
    expect(within(day).getByText('45 kg × 6 toistoa')).toBeVisible();
    expect(day).not.toHaveTextContent('95 kg');

    await user.click(
      within(screen.getByTestId('exercise-sparklines')).getByRole('button', {
        name: /Penkkipunnerrus/,
      }),
    );
    const dialog = screen.getByRole('dialog', { name: /Leevi.*Penkkipunnerrus/ });
    expect(within(dialog).queryByRole('button', { name: /Julie/ })).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: `Leevi ${today}: 72 kg` }));
    const detail = within(dialog).getByTestId('chart-point-tooltip');
    expect(detail).toHaveTextContent('60 kg');
    expect(detail).toHaveTextContent('50 kg × 6');
    expect(detail).toHaveTextContent('72 kg');
    await user.click(dialog);
    expect(screen.queryByRole('dialog')).toBeNull();
    await act(() => store.deleteSession(second));
    expect(day).not.toHaveTextContent('45 kg');
    expect(within(day).getByText('50 kg × 6 toistoa')).toBeVisible();
    await user.click(picker().getByRole('button', { name: 'Julie' }));
    expect(screen.queryByTestId('heatmap-day-detail')).toBeNull();
    store.dispose();
  });

  it('groups alternating sets by participant in active, read-only and history views without reordering stored sets', async () => {
    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-partner-order' });
    await store.initialize();
    const session = await store.createSession({
      createdBy: 'lifter-julie',
      participantIds: ['lifter-joel', 'lifter-julie'],
    });
    for (const [lifterId, weightKg] of [
      ['lifter-julie', 35],
      ['lifter-joel', 60],
      ['lifter-julie', 32.5],
      ['lifter-joel', 65],
    ] as const) {
      await store.addSet({
        sessionId: session.id,
        lifterId,
        weightKg,
        reps: 5,
        exerciseId: 'ex-bench-press',
        loggedBy: 'lifter-julie',
      });
    }
    const expectOrdered = (container: HTMLElement) => {
      const rows = within(container).getAllByText(/kg × 5 toistoa$/);
      expect(rows.map((row) => row.textContent)).toEqual([
        '60 kg × 5 toistoa',
        '65 kg × 5 toistoa',
        '35 kg × 5 toistoa',
        '32.5 kg × 5 toistoa',
      ]);
      expect(
        within(container)
          .getAllByText(/^#\d+$/)
          .map((el) => el.textContent),
      ).toEqual(['#1', '#2', '#1', '#2']);
    };
    localStorage.setItem('partner-user', 'lifter-julie');
    render(<App store={store} mainUserStorageKey="partner-user" />);
    expectOrdered(await screen.findByTestId('session-exercise-group-ex-bench-press'));
    await user.click(screen.getByRole('tab', { name: 'Asetukset' }));
    await user.click(screen.getByRole('button', { name: /Leevi.*Vaihda napauttamalla/ }));
    await user.click(screen.getByRole('tab', { name: 'Treeni' }));
    expectOrdered(await screen.findByTestId(`live-session-card-${session.id}`));
    await act(() => store.endSession(session.id));
    await user.click(screen.getByRole('tab', { name: 'Historia' }));
    const article = await screen.findByRole('article');
    await user.click(within(article).getByRole('button', { name: /Penkkipunnerrus/ }));
    expectOrdered(article);
    expect(store.getSnapshot().sets.map((set) => set.weightKg)).toEqual([35, 60, 32.5, 65]);
    store.dispose();
  });

  it('shows user-specific previous workout sets for the selected exercise while logging and hides when none exist', async () => {
    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-previous-sets-in-logger' });
    await store.initialize();

    // Older session for Joel: Penkki 60 kg × 8
    const older = await store.createSession({
      createdBy: 'lifter-joel',
      participantIds: ['lifter-joel', 'lifter-julie'],
      sessionDate: '2026-11-10',
      now: new Date(2026, 10, 10, 17, 0, 0),
    });
    await store.addSet({
      sessionId: older.id,
      lifterId: 'lifter-joel',
      exerciseId: 'ex-bench-press',
      weightKg: 60,
      reps: 8,
      loggedBy: 'lifter-joel',
    });
    await store.endSession(older.id, new Date(2026, 10, 10, 18, 0, 0));

    // Latest previous session: Joel did 2 Penkki sets (70×5, 72.5×4) and 1 Kyykky set (100×6); Julie did only Kyykky (65×8)
    const latestPrev = await store.createSession({
      createdBy: 'lifter-joel',
      participantIds: ['lifter-joel', 'lifter-julie'],
      sessionDate: '2026-11-25',
      now: new Date(2026, 10, 25, 17, 0, 0),
    });
    await store.addSet({
      sessionId: latestPrev.id,
      lifterId: 'lifter-joel',
      exerciseId: 'ex-bench-press',
      weightKg: 70,
      reps: 5,
      loggedBy: 'lifter-joel',
    });
    await store.addSet({
      sessionId: latestPrev.id,
      lifterId: 'lifter-joel',
      exerciseId: 'ex-bench-press',
      weightKg: 72.5,
      reps: 4,
      loggedBy: 'lifter-joel',
    });
    await store.addSet({
      sessionId: latestPrev.id,
      lifterId: 'lifter-joel',
      exerciseId: 'ex-squat',
      weightKg: 100,
      reps: 6,
      loggedBy: 'lifter-joel',
    });
    await store.addSet({
      sessionId: latestPrev.id,
      lifterId: 'lifter-julie',
      exerciseId: 'ex-squat',
      weightKg: 65,
      reps: 8,
      loggedBy: 'lifter-julie',
    });
    await store.endSession(latestPrev.id, new Date(2026, 10, 25, 18, 0, 0));

    // Active session today with Joel & Julie
    await store.createSession({
      createdBy: 'lifter-joel',
      participantIds: ['lifter-joel', 'lifter-julie'],
    });

    localStorage.setItem('prev-sets-main-user', 'lifter-joel');
    render(<App store={store} mainUserStorageKey="prev-sets-main-user" />);

    // Default exercise is Penkkipunnerrus for Joel -> shows latest previous workout (2026-11-25), NOT older 2026-11-10
    const prevBox = await screen.findByTestId('previous-exercise-sets');
    expect(within(prevBox).getByText(/2026-11-25/)).toBeInTheDocument();
    expect(within(prevBox).getByText('5 × 70 kg')).toBeInTheDocument();
    expect(within(prevBox).getByText('4 × 72.5 kg')).toBeInTheDocument();
    expect(within(prevBox).queryByText('8 × 60 kg')).not.toBeInTheDocument();

    // Switch "Kenelle kirjataan" to Julie -> Julie has no Penkki sets, so nothing is displayed
    await user.click(screen.getByRole('button', { name: 'Julie' }));
    expect(screen.queryByTestId('previous-exercise-sets')).not.toBeInTheDocument();

    // Switch body group to Alakroppa -> Kyykky -> shows Julie's Kyykky set (8 × 65 kg)
    await user.click(
      within(screen.getByRole('group', { name: 'Liikeryhmä' })).getByRole('button', {
        name: 'Alakroppa',
      }),
    );
    await selectExerciseOption(user, 'Liike', 'Kyykky');
    const julieSquatBox = await screen.findByTestId('previous-exercise-sets');
    expect(within(julieSquatBox).getByText('8 × 65 kg')).toBeInTheDocument();

    // Switch back to Joel -> shows Joel's Kyykky set (6 × 100 kg)
    await user.click(screen.getByRole('button', { name: 'Joel' }));
    const joelSquatBox = await screen.findByTestId('previous-exercise-sets');
    expect(within(joelSquatBox).getByText('6 × 100 kg')).toBeInTheDocument();

    store.dispose();
  });

  it('orders exercises alphabetically (Finnish A–Ö) across Treeni, Kehitys, and Asetukset and switches Kehitys PR heading for Arvioitu 1RM', async () => {
    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-alpha-and-e1rm-heading' });
    await store.initialize();

    await store.addExercise({ name: 'Ylätalja', category: 'machine' });
    await store.addExercise({ name: 'Alatalja', category: 'machine' });
    await store.addExercise({ name: 'Äärikyykky', category: 'barbell' });

    const expectedOrder = [
      'Alatalja',
      'Kyykky',
      'Leuanveto',
      'Maastaveto',
      'Penkkipunnerrus',
      'Vinopenkki käsipainoilla',
      'Ylätalja',
      'Äärikyykky',
    ];

    expect(store.getSnapshot().exercises.map((e) => e.name)).toEqual(expectedOrder);

    localStorage.setItem('alpha-user', 'lifter-julie');
    render(<App store={store} mainUserStorageKey="alpha-user" />);

    const expectedUpperOrder = [
      'Alatalja',
      'Leuanveto',
      'Penkkipunnerrus',
      'Vinopenkki käsipainoilla',
      'Ylätalja',
    ];
    const expectedLowerOrder = ['Kyykky', 'Maastaveto', 'Äärikyykky'];

    // 1. Treeni exercise select options are strictly alphabetical (A–Ö) within each body group
    await user.click(await screen.findByRole('button', { name: /Uusi treeni/i }));
    await user.click(screen.getByRole('button', { name: /Aloita treeni/i }));
    expect(await getExerciseMenuOptionLabels(user, 'Liike')).toEqual(expectedUpperOrder);

    await user.click(
      within(screen.getByRole('group', { name: 'Liikeryhmä' })).getByRole('button', {
        name: 'Alakroppa',
      }),
    );
    expect(await getExerciseMenuOptionLabels(user, 'Liike')).toEqual(expectedLowerOrder);

    // 2. Kehitys exercise select options are strictly alphabetical within each group AND PR heading toggles on Arvioitu 1RM
    await user.click(screen.getByRole('tab', { name: /Kehitys/i }));
    await screen.findByLabelText('Kehityksen liike');
    expect(await getExerciseMenuOptionLabels(user, 'Kehityksen liike')).toEqual(
      expectedUpperOrder,
    );

    await user.click(
      within(screen.getByRole('group', { name: 'Kehityksen liikeryhmä' })).getByRole('button', {
        name: 'Alakroppa',
      }),
    );
    expect(await getExerciseMenuOptionLabels(user, 'Kehityksen liike')).toEqual(
      expectedLowerOrder,
    );

    await user.click(
      within(screen.getByRole('group', { name: 'Kehityksen liikeryhmä' })).getByRole('button', {
        name: 'Yläkroppa',
      }),
    );

    // Default metric ("Maksimipaino") shows "Porukan omat ennätykset"
    expect(
      screen.getByRole('heading', { name: 'Porukan omat ennätykset' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Porukan arvioidut ykkösmaksimit' }),
    ).not.toBeInTheDocument();

    // Selecting "Arvioitu 1RM" changes heading to "Porukan arvioidut ykkösmaksimit"
    await user.click(screen.getByRole('button', { name: /Arvioitu 1RM/i }));
    expect(
      screen.getByRole('heading', { name: 'Porukan arvioidut ykkösmaksimit' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Porukan omat ennätykset' }),
    ).not.toBeInTheDocument();

    // Switching to Leuanveto (Kehonpaino mode, where 1RM does not apply) shows "Porukan omat ennätykset",
    // while switching Leuanveto to "+ Kilot" restores "Porukan arvioidut ykkösmaksimit"
    await selectExerciseOption(user, 'Kehityksen liike', 'Leuanveto');
    expect(
      screen.getByRole('heading', { name: 'Porukan omat ennätykset' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '+ Kilot' }));
    expect(
      screen.getByRole('heading', { name: 'Porukan arvioidut ykkösmaksimit' }),
    ).toBeInTheDocument();

    // Selecting "Maksimipaino" switches back to "Porukan omat ennätykset"
    await user.click(screen.getByRole('button', { name: /Maksimipaino/i }));
    expect(
      screen.getByRole('heading', { name: 'Porukan omat ennätykset' }),
    ).toBeInTheDocument();

    // 3. Asetukset "Hallitse liikkeitä" list is also ordered alphabetically, including after renaming
    await user.click(screen.getByRole('tab', { name: /Asetukset/i }));
    const settingsList = await screen.findByTestId('settings-exercises-list');
    const getSettingsExerciseNames = () =>
      within(settingsList).getAllByRole('heading', { level: 4 }).map((el) => el.textContent);
    expect(getSettingsExerciseNames()).toEqual(expectedOrder);

    // Rename "Ylätalja" -> "B-talja" as admin Joel and confirm it re-sorts right after "Alatalja"
    const ylatalja = store.getSnapshot().exercises.find((e) => e.name === 'Ylätalja')!;
    await act(async () => {
      await store.renameExercise(ylatalja.id, 'B-talja', 'lifter-joel');
    });
    expect(getSettingsExerciseNames()).toEqual([
      'Alatalja',
      'B-talja',
      'Kyykky',
      'Leuanveto',
      'Maastaveto',
      'Penkkipunnerrus',
      'Vinopenkki käsipainoilla',
      'Äärikyykky',
    ]);

    store.dispose();
  });

  it('defaults a new session to Penkki / Penkkipunnerrus, preserves the latest exercise choice across tabs, and resets to Penkki on the next new session', async () => {
    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-default-penkki-new-session' });
    await store.initialize();

    await store.addExercise({ name: 'Alatalja', category: 'machine' });

    localStorage.setItem('penkki-default-user', 'lifter-julie');
    render(<App store={store} mainUserStorageKey="penkki-default-user" />);

    // 1. Start Session #1 -> defaults to Penkkipunnerrus (not Alatalja or Kyykky, and not Vinopenkki käsipainoilla)
    await user.click(await screen.findByRole('button', { name: /Uusi treeni/i }));
    await user.click(screen.getByRole('button', { name: /Aloita treeni/i }));
    expect(screen.getByLabelText('Liike')).toHaveAttribute(
      'data-selected-exercise-id',
      'ex-bench-press',
    );

    // 2. Switch group to Alakroppa -> Kyykky and adjust sliders -> preserved across Treeni -> Historia -> Kehitys -> Treeni
    await user.click(
      within(screen.getByRole('group', { name: 'Liikeryhmä' })).getByRole('button', {
        name: 'Alakroppa',
      }),
    );
    await selectExerciseOption(user, 'Liike', 'Kyykky');
    fireEvent.change(screen.getByRole('slider', { name: 'Toistot' }), {
      target: { value: '9' }, // 10 toistoa
    });
    fireEvent.change(screen.getByRole('slider', { name: 'Paino' }), {
      target: { value: '20' }, // 20 + 20 * 2.5 = 70 kg
    });

    await user.click(screen.getByRole('tab', { name: /Historia/i }));
    await user.click(screen.getByRole('tab', { name: /Kehitys/i }));
    await user.click(screen.getByRole('tab', { name: /Treeni/i }));

    expect(await screen.findByLabelText('Liike')).toHaveAttribute(
      'data-selected-exercise-id',
      'ex-squat',
    );
    expect(screen.getByRole('slider', { name: 'Toistot' })).toHaveAttribute(
      'aria-valuetext',
      '10 toistoa',
    );
    expect(screen.getByRole('slider', { name: 'Paino' })).toHaveAttribute(
      'aria-valuetext',
      '70 kg',
    );

    // 3. End Session #1, rename Penkkipunnerrus -> "Penkki", and start Session #2 -> defaults to "Penkki" with 20–120 kg bench stops
    await user.click(screen.getByRole('button', { name: /Lopeta treeni/i }));
    expect(await screen.findByRole('button', { name: /Uusi treeni/i })).toBeInTheDocument();

    await act(async () => {
      await store.renameExercise('ex-bench-press', 'Penkki', 'lifter-joel');
    });

    await user.click(screen.getByRole('button', { name: /Uusi treeni/i }));
    await user.click(screen.getByRole('button', { name: /Aloita treeni/i }));

    const exerciseSelect = await screen.findByLabelText('Liike');
    expect(exerciseSelect).toHaveAttribute('data-selected-exercise-id', 'ex-bench-press');
    expect(exerciseSelect).toHaveTextContent('Penkki');

    const renamedBench = store.getSnapshot().exercises.find((e) => e.id === 'ex-bench-press')!;
    const benchOpts = getRawWeightOptionsForExercise(renamedBench);
    expect(benchOpts[0]).toBe(20);
    expect(benchOpts[benchOpts.length - 1]).toBe(120);

    store.dispose();
  });

  it('groups exercises into Yläkroppa, Alakroppa, and Keskikroppa for 2-step selection and prompts for group on new exercises', async () => {
    // 1. Verify automatic classification for existing/legacy exercises
    expect(inferExerciseBodyGroup('Penkkipunnerrus', 'barbell')).toBe('upper');
    expect(inferExerciseBodyGroup('Leuanveto', 'pullup')).toBe('upper');
    expect(inferExerciseBodyGroup('Yliveto', 'dumbbell_single')).toBe('upper');
    expect(inferExerciseBodyGroup('Kyykky', 'barbell')).toBe('lower');
    expect(inferExerciseBodyGroup('Maastaveto', 'barbell')).toBe('lower');
    expect(inferExerciseBodyGroup('Jalkaprässi', 'machine')).toBe('lower');
    expect(inferExerciseBodyGroup('Vatsarutistus', 'bodyweight')).toBe('core');
    expect(inferExerciseBodyGroup('Lankku', 'bodyweight')).toBe('core');
    expect(inferExerciseBodyGroup('Jalkojen nosto', 'bodyweight')).toBe('core');
    expect(inferExerciseBodyGroup('Selänojennus', 'bodyweight')).toBe('core');

    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-body-groups-2step' });
    await store.initialize();

    localStorage.setItem('group-test-user', 'lifter-julie');
    render(<App store={store} mainUserStorageKey="group-test-user" />);

    await user.click(await screen.findByRole('button', { name: /Uusi treeni/i }));
    await user.click(screen.getByRole('button', { name: /Aloita treeni/i }));

    // 2. Two-step selection in Treeni: defaults to Yläkroppa (Penkkipunnerrus)
    const sessionGroupBar = screen.getByRole('group', { name: 'Liikeryhmä' });
    const sessionSelect = screen.getByLabelText('Liike');
    expect(within(sessionGroupBar).getByRole('button', { name: 'Yläkroppa' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(await getExerciseMenuOptionLabels(user, 'Liike')).toEqual([
      'Leuanveto',
      'Penkkipunnerrus',
      'Vinopenkki käsipainoilla',
    ]);

    // Switch to Alakroppa -> only lower-body exercises shown
    await user.click(within(sessionGroupBar).getByRole('button', { name: 'Alakroppa' }));
    expect(await getExerciseMenuOptionLabels(user, 'Liike')).toEqual(['Kyykky', 'Maastaveto']);

    // Switch to Keskikroppa (empty initially) -> disabled select & disabled Add Set button
    await user.click(within(sessionGroupBar).getByRole('button', { name: 'Keskikroppa' }));
    expect(sessionSelect).toBeDisabled();
    expect(screen.getByRole('button', { name: /Lisää sarja \(Julie\)/i })).toBeDisabled();

    // 3. Quick-add new exercise in Treeni prompts for one of the 3 groups before saving
    await user.click(screen.getByRole('button', { name: '+ Uusi liike' }));
    await user.type(screen.getByLabelText('Uuden liikkeen nimi'), 'Vatsarutistus');
    await user.selectOptions(screen.getByLabelText('Uuden liikkeen tyyppi'), 'bodyweight');

    const quickSaveBtn = screen.getByRole('button', { name: 'Tallenna liike' });
    expect(quickSaveBtn).toBeDisabled();

    const quickGroupPicker = screen.getByRole('group', { name: 'Uuden liikkeen ryhmä' });
    await user.click(within(quickGroupPicker).getByRole('button', { name: 'Keskikroppa' }));
    expect(quickSaveBtn).toBeEnabled();
    await user.click(quickSaveBtn);

    // Newly added core exercise is now selectable under Keskikroppa
    expect(sessionSelect).toBeEnabled();
    expect(await getExerciseMenuOptionLabels(user, 'Liike')).toEqual(['Vatsarutistus']);

    // 4. SettingsTab also prompts for group before allowing "Lisää liike"
    await user.click(screen.getByRole('tab', { name: /Asetukset/i }));
    await user.type(screen.getByLabelText('Hallittavan uuden liikkeen nimi'), 'Jalkaprässi');
    const settingsAddBtn = screen.getByRole('button', { name: 'Lisää liike' });
    expect(settingsAddBtn).toBeDisabled();

    await user.click(
      within(screen.getByRole('group', { name: 'Hallittavan uuden liikkeen ryhmä' })).getByRole(
        'button',
        { name: 'Alakroppa' },
      ),
    );
    expect(settingsAddBtn).toBeEnabled();
    await user.click(settingsAddBtn);

    expect(await screen.findByText('Jalkaprässi')).toBeInTheDocument();
    expect(store.getSnapshot().exercises.find((e) => e.name === 'Jalkaprässi')?.bodyGroup).toBe(
      'lower',
    );

    // 5. Kehitys tab also uses 2-step group -> exercise selection
    await user.click(screen.getByRole('tab', { name: /Kehitys/i }));
    const progressGroupBar = await screen.findByRole('group', { name: 'Kehityksen liikeryhmä' });

    await user.click(within(progressGroupBar).getByRole('button', { name: 'Keskikroppa' }));
    expect(await getExerciseMenuOptionLabels(user, 'Kehityksen liike')).toEqual([
      'Vatsarutistus',
    ]);

    await user.click(within(progressGroupBar).getByRole('button', { name: 'Alakroppa' }));
    expect(await getExerciseMenuOptionLabels(user, 'Kehityksen liike')).toEqual([
      'Jalkaprässi',
      'Kyykky',
      'Maastaveto',
    ]);

    store.dispose();
  });

  it('allows only Joel (admin) to change an exercise body group in Asetukset', async () => {
    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-admin-edit-body-group' });
    await store.initialize();

    const custom = await store.addExercise({
      name: 'Pallof-punnerrus',
      category: 'machine',
      bodyGroup: 'upper', // initially misclassified
    });

    // Non-admin Julie cannot change bodyGroup via store
    await expect(
      store.renameExercise(custom.id, custom.name, 'lifter-julie', 'core'),
    ).rejects.toThrow(/Vain Joel/i);

    localStorage.setItem('edit-group-user', 'lifter-joel');
    render(<App store={store} mainUserStorageKey="edit-group-user" />);

    await user.click(await screen.findByRole('tab', { name: /Asetukset/i }));
    await user.click(
      screen.getByRole('button', { name: /Muokkaa liikkeen Pallof-punnerrus nimeä/i }),
    );

    const groupPicker = screen.getByRole('group', { name: 'Ryhmä liikkeelle Pallof-punnerrus' });
    expect(within(groupPicker).getByRole('button', { name: 'Yläkroppa' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // Reclassify to Keskikroppa and save
    await user.click(within(groupPicker).getByRole('button', { name: 'Keskikroppa' }));
    await user.click(
      screen.getByRole('button', { name: /Tallenna liikkeen Pallof-punnerrus nimi/i }),
    );

    expect(
      await screen.findByText(/Liike päivitetty: Pallof-punnerrus \(Keskikroppa\)/i),
    ).toBeInTheDocument();
    expect(store.getSnapshot().exercises.find((e) => e.id === custom.id)?.bodyGroup).toBe('core');

    // Verify it now appears under Keskikroppa in Kehitys
    await user.click(screen.getByRole('tab', { name: /Kehitys/i }));
    const progressGroupBar = await screen.findByRole('group', { name: 'Kehityksen liikeryhmä' });
    await user.click(within(progressGroupBar).getByRole('button', { name: 'Keskikroppa' }));
    expect(await getExerciseMenuOptionLabels(user, 'Kehityksen liike')).toEqual([
      'Pallof-punnerrus',
    ]);

    store.dispose();
  });

  it('supports Smith weight type with Tanko = 0 kg slider label, 0–140 kg stops, and plain kg formatting', async () => {
    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-smith-weight-type' });
    await store.initialize();

    localStorage.setItem('smith-user', 'lifter-joel');
    render(<App store={store} mainUserStorageKey="smith-user" />);

    await user.click(await screen.findByRole('button', { name: /Uusi treeni/i }));
    await user.click(screen.getByRole('button', { name: /Aloita treeni/i }));

    // Quick-add a Smith exercise in Treeni
    await user.click(screen.getByRole('button', { name: '+ Uusi liike' }));
    await user.type(screen.getByLabelText('Uuden liikkeen nimi'), 'Smith-penkki');
    const quickCategorySelect = screen.getByLabelText('Uuden liikkeen tyyppi');
    expect(
      within(quickCategorySelect).getByRole('option', { name: 'Smith (tanko = 0 kg)' }),
    ).toBeInTheDocument();
    await user.selectOptions(quickCategorySelect, 'smith');
    await user.click(
      within(screen.getByRole('group', { name: 'Uuden liikkeen ryhmä' })).getByRole('button', {
        name: 'Yläkroppa',
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Tallenna liike' }));

    // Slider options for Smith: 0..140 kg in 2.5 kg steps, default 20 kg x 8 reps
    const smithExercise = store.getSnapshot().exercises.find((e) => e.name === 'Smith-penkki')!;
    expect(smithExercise.category).toBe('smith');
    const rawStops = getRawWeightOptionsForExercise(smithExercise);
    expect(rawStops[0]).toBe(0);
    expect(rawStops[1]).toBe(2.5);
    expect(rawStops[rawStops.length - 1]).toBe(140);

    const weightSlider = screen.getByRole('slider', { name: 'Paino (Tanko = 0 kg)' });
    const repsSlider = screen.getByRole('slider', { name: 'Toistot' });
    expect(weightSlider).toHaveAttribute('aria-valuetext', '20 kg');
    expect(repsSlider).toHaveAttribute('aria-valuetext', '8 toistoa');

    // Log 0 kg (empty bar) -> plain "0 kg" without "+" sign
    fireEvent.change(weightSlider, { target: { value: '0' } });
    expect(weightSlider).toHaveAttribute('aria-valuetext', '0 kg');
    await user.click(screen.getByRole('button', { name: /Lisää sarja \(Joel\)/i }));
    expect(await screen.findByText('0 kg × 8 toistoa')).toBeInTheDocument();

    // Log 40 kg (index 16) -> plain "40 kg" without "+" sign
    fireEvent.change(weightSlider, { target: { value: '16' } });
    expect(weightSlider).toHaveAttribute('aria-valuetext', '40 kg');
    await user.click(screen.getByRole('button', { name: /Lisää sarja \(Joel\)/i }));
    expect(await screen.findByText('40 kg × 8 toistoa')).toBeInTheDocument();

    // Verify Asetukset shows Smith option in category select and in exercise list
    await user.click(screen.getByRole('tab', { name: /Asetukset/i }));
    const settingsCategorySelect = screen.getByLabelText('Hallittavan uuden liikkeen kategoria');
    expect(
      within(settingsCategorySelect).getByRole('option', { name: 'Smith (tanko = 0 kg)' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Yläkroppa · Smith \(tanko = 0 kg\)/i)).toBeInTheDocument();

    store.dispose();
  });

  it('groups bracketed exercise variants into a single base entry with a continuation sub-step in both Treeni and Kehitys', async () => {
    // 1. Unit checks for parsing and formatting bracketed variants
    expect(parseExerciseVariantName('Pystypunnerrus (kp)')).toEqual({
      baseName: 'Pystypunnerrus',
      variant: 'kp',
    });
    expect(parseExerciseVariantName('Penkki')).toEqual({
      baseName: 'Penkki',
      variant: null,
    });
    expect(formatVariantLabel('kp')).toBe('KP');
    expect(formatVariantLabel('laite')).toBe('Laite');
    expect(formatVariantLabel('smith')).toBe('Smith');
    expect(formatVariantLabel('talja')).toBe('Talja');

    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-grouped-exercise-variants' });
    await store.initialize();

    const pystyKp = await store.addExercise({
      name: 'Pystypunnerrus (kp)',
      category: 'dumbbell',
      bodyGroup: 'upper',
    });
    const pystyLaite = await store.addExercise({
      name: 'Pystypunnerrus (laite)',
      category: 'machine',
      bodyGroup: 'upper',
    });
    const pystySmith = await store.addExercise({
      name: 'Pystypunnerrus (smith)',
      category: 'smith',
      bodyGroup: 'upper',
    });
    const ojentajatTalja = await store.addExercise({
      name: 'Ojentajat (talja)',
      category: 'machine',
      bodyGroup: 'upper',
    });

    const upperEntries = buildExerciseMenuEntries(
      store.getSnapshot().exercises.filter((e) => e.bodyGroup === 'upper'),
    );
    const pystyGroup = upperEntries.find((e) => e.baseName === 'Pystypunnerrus');
    expect(pystyGroup?.kind).toBe('group');
    if (pystyGroup?.kind === 'group') {
      expect(pystyGroup.variants.map((v) => v.label)).toEqual(['KP', 'Laite', 'Smith']);
    }
    const ojentajatGroup = upperEntries.find((e) => e.baseName === 'Ojentajat');
    expect(ojentajatGroup?.kind).toBe('group');
    if (ojentajatGroup?.kind === 'group') {
      expect(ojentajatGroup.variants.map((v) => v.label)).toEqual(['Talja']);
    }

    localStorage.setItem('grouped-variant-user', 'lifter-joel');
    render(<App store={store} mainUserStorageKey="grouped-variant-user" />);

    // 2. Treeni tab: only one "Pystypunnerrus" and one "Ojentajat" in step 1
    await user.click(await screen.findByRole('button', { name: /Uusi treeni/i }));
    await user.click(screen.getByRole('button', { name: /Aloita treeni/i }));

    await user.click(screen.getByLabelText('Liike'));
    // Opening the menu locks background scroll (preventing iOS background scroll-through)
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.body.style.position).toBe('fixed');

    const sessionListbox = screen.getByRole('listbox', { name: 'Liike' });
    expect(within(sessionListbox).getByRole('option', { name: 'Pystypunnerrus' })).toBeInTheDocument();
    expect(within(sessionListbox).getByRole('option', { name: 'Ojentajat' })).toBeInTheDocument();
    expect(
      within(sessionListbox).queryByRole('option', { name: /Pystypunnerrus \(/i }),
    ).not.toBeInTheDocument();
    expect(
      within(sessionListbox).queryByRole('option', { name: /Ojentajat \(/i }),
    ).not.toBeInTheDocument();

    // Clicking "Pystypunnerrus" opens continuation sub-step with KP, Laite, Smith
    await user.click(within(sessionListbox).getByRole('option', { name: 'Pystypunnerrus' }));
    const variantListbox = screen.getByRole('listbox', { name: 'Pystypunnerrus vaihtoehdot' });
    expect(
      within(variantListbox)
        .getAllByRole('option')
        .map((opt) => opt.textContent),
    ).toEqual(['KP', 'Laite', 'Smith']);

    // Back button returns to step 1, then select Ojentajat -> Talja
    await user.click(screen.getByRole('button', { name: /Takaisin/i }));
    await user.click(
      within(screen.getByRole('listbox', { name: 'Liike' })).getByRole('option', {
        name: 'Ojentajat',
      }),
    );
    await user.click(
      within(screen.getByRole('listbox', { name: 'Ojentajat vaihtoehdot' })).getByRole('option', {
        name: 'Talja',
      }),
    );
    expect(screen.getByLabelText('Liike')).toHaveAttribute(
      'data-selected-exercise-id',
      ojentajatTalja.id,
    );
    expect(screen.getByLabelText('Liike')).toHaveTextContent('Ojentajat (talja)');

    // Select Pystypunnerrus -> Smith in Treeni
    await user.click(screen.getByLabelText('Liike'));
    await user.click(
      within(screen.getByRole('listbox', { name: 'Liike' })).getByRole('option', {
        name: 'Pystypunnerrus',
      }),
    );
    await user.click(
      within(screen.getByRole('listbox', { name: 'Pystypunnerrus vaihtoehdot' })).getByRole(
        'option',
        { name: 'Smith' },
      ),
    );
    expect(screen.getByLabelText('Liike')).toHaveAttribute(
      'data-selected-exercise-id',
      pystySmith.id,
    );
    expect(screen.getByLabelText('Liike')).toHaveTextContent('Pystypunnerrus (smith)');

    // 3. Kehitys tab: same grouped 2-step flow
    await user.click(screen.getByRole('tab', { name: /Kehitys/i }));
    await user.click(await screen.findByLabelText('Kehityksen liike'));
    await user.click(
      within(screen.getByRole('listbox', { name: 'Kehityksen liike' })).getByRole('option', {
        name: 'Pystypunnerrus',
      }),
    );
    await user.click(
      within(screen.getByRole('listbox', { name: 'Pystypunnerrus vaihtoehdot' })).getByRole(
        'option',
        { name: 'KP' },
      ),
    );
    expect(screen.getByLabelText('Kehityksen liike')).toHaveAttribute(
      'data-selected-exercise-id',
      pystyKp.id,
    );
    expect(screen.getByLabelText('Kehityksen liike')).toHaveTextContent('Pystypunnerrus (kp)');

    // Switch to Laite variant and verify active badge in step 1
    await user.click(screen.getByLabelText('Kehityksen liike'));
    await user.click(
      within(screen.getByRole('listbox', { name: 'Kehityksen liike' })).getByRole('option', {
        name: /Pystypunnerrus/i,
      }),
    );
    await user.click(
      within(screen.getByRole('listbox', { name: 'Pystypunnerrus vaihtoehdot' })).getByRole(
        'option',
        { name: 'Laite' },
      ),
    );
    expect(screen.getByLabelText('Kehityksen liike')).toHaveAttribute(
      'data-selected-exercise-id',
      pystyLaite.id,
    );

    // 4. Preserves root menu scroll position when opening a variant group and pressing Takaisin
    await user.click(screen.getByLabelText('Kehityksen liike'));
    const rootList = screen.getByRole('listbox', { name: 'Kehityksen liike' });
    rootList.scrollTop = 185;
    await user.click(within(rootList).getByRole('option', { name: 'Pystypunnerrus' }));
    await user.click(screen.getByRole('button', { name: /Takaisin/i }));
    expect(screen.getByRole('listbox', { name: 'Kehityksen liike' }).scrollTop).toBe(185);
    await user.click(screen.getByRole('button', { name: 'Sulje' }));

    store.dispose();
  });

  it('combines bodyweight/pullup into one weight type and lets admin (Joel) edit exercise weight types in Asetukset', async () => {
    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-admin-edit-category' });
    await store.initialize();

    const dippi = await store.addExercise({
      name: 'Dippi',
      category: 'bodyweight',
      bodyGroup: 'upper',
    });

    // Non-admin Julie cannot change category via store
    await expect(
      store.renameExercise(dippi.id, dippi.name, 'lifter-julie', dippi.bodyGroup, 'machine'),
    ).rejects.toThrow(/Vain Joel/i);

    localStorage.setItem('edit-cat-user', 'lifter-joel');
    render(<App store={store} mainUserStorageKey="edit-cat-user" />);

    // 1. In Treeni, bodyweight exercise "Dippi" supports Kuminauha / Kehonpaino / +kg
    await user.click(await screen.findByRole('button', { name: /Uusi treeni/i }));
    await user.click(screen.getByRole('button', { name: /Aloita treeni/i }));

    // Quick-add dropdown has combined Kehonpaino option and no separate Leuanveto option
    await user.click(screen.getByRole('button', { name: '+ Uusi liike' }));
    const quickTypeSelect = screen.getByLabelText('Uuden liikkeen tyyppi');
    expect(
      within(quickTypeSelect).getByRole('option', {
        name: 'Kehonpaino (Kuminauha / Kehonpaino / +kg)',
      }),
    ).toBeInTheDocument();
    expect(
      within(quickTypeSelect).queryByRole('option', { name: /Leuanveto/i }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Peruuta' }));

    await selectExerciseOption(user, 'Liike', 'Dippi');
    const weightSlider = screen.getByRole('slider', { name: 'Paino' });
    expect(weightSlider).toHaveAttribute('aria-valuetext', 'Kehonpaino');
    // Select +10 kg (index 5: Assisted=0, Bodyweight=1, 2.5=2, 5=3, 7.5=4, 10=5)
    fireEvent.change(weightSlider, { target: { value: '5' } });
    expect(weightSlider).toHaveAttribute('aria-valuetext', '+10 kg');
    await user.click(screen.getByRole('button', { name: /Lisää sarja \(Joel\)/i }));
    expect(await screen.findByText('+10 kg × 8 toistoa')).toBeInTheDocument();

    // 2. In Asetukset, Joel can change Dippi's weight type from bodyweight to machine
    await user.click(screen.getByRole('tab', { name: /Asetukset/i }));
    const settingsCatSelect = screen.getByLabelText('Hallittavan uuden liikkeen kategoria');
    expect(
      within(settingsCatSelect).getByRole('option', {
        name: 'Kehonpaino (Kuminauha / Kehonpaino / +kg)',
      }),
    ).toBeInTheDocument();
    expect(
      within(settingsCatSelect).queryByRole('option', { name: /Leuanveto/i }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Muokkaa liikkeen Dippi nimeä/i }));
    const editCategorySelect = screen.getByLabelText('Painotyyppi liikkeelle Dippi');
    expect(editCategorySelect).toHaveValue('bodyweight');
    await user.selectOptions(editCategorySelect, 'machine');
    await user.click(screen.getByRole('button', { name: /Tallenna liikkeen Dippi nimi/i }));

    expect(await screen.findByText(/Liike päivitetty: Dippi \(Yläkroppa\)/i)).toBeInTheDocument();
    expect(store.getSnapshot().exercises.find((e) => e.id === dippi.id)?.category).toBe('machine');
    expect(screen.getByText(/Yläkroppa · Laite \/ Talja \(kg\)/i)).toBeInTheDocument();

    store.dispose();
  });

  it('defaults Alakroppa in Kehitys to Kyykky (2-j), preserves Kehitys selections across tab switches, and breaks Paras sarja weight ties by higher reps', async () => {
    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-progress-defaults-and-ties' });
    await store.initialize();

    await store.addExercise({
      name: 'Bulgarialainen kyykky',
      category: 'dumbbell',
      bodyGroup: 'lower',
    });
    const kyykky2j = await store.addExercise({
      name: 'Kyykky (2-j)',
      category: 'barbell',
      bodyGroup: 'lower',
    });

    // Tuomas logs Penkkipunnerrus 70 kg x 6 on day 1, then 70 kg x 7 on day 2
    const s1 = await store.createSession({
      createdBy: 'lifter-tuomas',
      participantIds: ['lifter-tuomas'],
      sessionDate: '2026-11-10',
      now: new Date('2026-11-10T18:00:00'),
    });
    await store.addSet({
      sessionId: s1.id,
      lifterId: 'lifter-tuomas',
      exerciseId: 'ex-bench-press',
      weightKg: 70,
      reps: 6,
      loggedBy: 'lifter-tuomas',
    });
    await store.endSession(s1.id, new Date('2026-11-10T19:00:00'));

    const s2 = await store.createSession({
      createdBy: 'lifter-tuomas',
      participantIds: ['lifter-tuomas'],
      sessionDate: '2026-11-15',
      now: new Date('2026-11-15T18:00:00'),
    });
    await store.addSet({
      sessionId: s2.id,
      lifterId: 'lifter-tuomas',
      exerciseId: 'ex-bench-press',
      weightKg: 70,
      reps: 7,
      loggedBy: 'lifter-tuomas',
    });
    await store.endSession(s2.id, new Date('2026-11-15T19:00:00'));

    // Verify Paras sarja picks 70 kg × 7 (not 70 kg × 6)
    const benchEx = store.getSnapshot().exercises.find((e) => e.id === 'ex-bench-press')!;
    const prog = computeProgressionByLifter({
      sessions: store.getSnapshot().sessions,
      sets: store.getSnapshot().sets,
      exercise: benchEx,
      lifterIds: ['lifter-tuomas'],
      weightedMetric: 'topWeight',
      timeRange: 'all',
    });
    expect(prog.prsByLifter['lifter-tuomas']?.bestSetLabel).toBe('70 kg × 7');
    expect(prog.prsByLifter['lifter-tuomas']?.sessionDate).toBe('2026-11-15');

    localStorage.setItem('progress-persist-user', 'lifter-tuomas');
    render(<App store={store} mainUserStorageKey="progress-persist-user" />);

    await user.click(await screen.findByRole('tab', { name: /Kehitys/i }));
    expect(await screen.findByText(/Paras sarja: 70 kg × 7/i)).toBeInTheDocument();

    // 1. Switching to Alakroppa selects "Kyykky (2-j)" instead of "Bulgarialainen kyykky"
    const progressGroupBar = screen.getByRole('group', { name: 'Kehityksen liikeryhmä' });
    await user.click(within(progressGroupBar).getByRole('button', { name: 'Alakroppa' }));
    expect(screen.getByLabelText('Kehityksen liike')).toHaveAttribute(
      'data-selected-exercise-id',
      kyykky2j.id,
    );
    expect(screen.getByLabelText('Kehityksen liike')).toHaveTextContent('Kyykky (2-j)');

    // 2. Switching to Treeni and back to Kehitys preserves Alakroppa + Kyykky (2-j)
    await user.click(screen.getByRole('tab', { name: /Treeni/i }));
    await user.click(screen.getByRole('tab', { name: /Kehitys/i }));
    expect(await screen.findByLabelText('Kehityksen liike')).toHaveAttribute(
      'data-selected-exercise-id',
      kyykky2j.id,
    );

    // 3. Switching to "Oma näkymä", then Treeni, then back to Kehitys preserves "Oma näkymä"
    await user.click(screen.getByRole('button', { name: /Oma näkymä/i }));
    expect(screen.getByRole('button', { name: /Oma näkymä/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('tab', { name: /Treeni/i }));
    await user.click(screen.getByRole('tab', { name: /Kehitys/i }));
    expect(await screen.findByRole('button', { name: /Oma näkymä/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    store.dispose();
  });

  it('shows "Toistot (per puoli)" for one-sided exercises and allows admin (Joel) to toggle Per puoli in Asetukset', async () => {
    // 1. Verify automatic detection of one-sided exercises
    expect(inferExercisePerSide('Kyykky (1-j)', 'lower')).toBe(true);
    expect(inferExercisePerSide('Prässi (1-j)', 'lower')).toBe(true);
    expect(inferExercisePerSide('Kyykky (2-j)', 'lower')).toBe(false);
    expect(inferExercisePerSide('Bulgarialainen kyykky (kp)', 'lower')).toBe(true);
    expect(inferExercisePerSide('Bulgarialainen kyykky (smith)', 'lower')).toBe(true);
    expect(inferExercisePerSide('Olkapää ulkokierto', 'upper')).toBe(true);
    expect(inferExercisePerSide('Vipunosto (talja)', 'upper')).toBe(true);
    expect(inferExercisePerSide('Vipunosto (kp)', 'upper')).toBe(false);
    expect(inferExercisePerSide('Penkki', 'upper')).toBe(false);

    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-per-side-reps' });
    await store.initialize();

    await store.addExercise({
      name: 'Kyykky (1-j)',
      category: 'barbell',
      bodyGroup: 'lower',
    });
    await store.addExercise({
      name: 'Bulgarialainen kyykky (kp)',
      category: 'dumbbell',
      bodyGroup: 'lower',
    });
    await store.addExercise({
      name: 'Olkapää ulkokierto',
      category: 'machine',
      bodyGroup: 'upper',
    });
    await store.addExercise({
      name: 'Vipunosto (talja)',
      category: 'machine',
      bodyGroup: 'upper',
    });
    const customRow = await store.addExercise({
      name: 'Kulmasoutu',
      category: 'dumbbell_single',
      bodyGroup: 'upper',
    });

    localStorage.setItem('per-side-user', 'lifter-joel');
    render(<App store={store} mainUserStorageKey="per-side-user" />);

    await user.click(await screen.findByRole('button', { name: /Uusi treeni/i }));
    await user.click(screen.getByRole('button', { name: /Aloita treeni/i }));

    // Normal exercise (Penkkipunnerrus) shows plain "Toistot"
    expect(screen.getByRole('slider', { name: 'Toistot' })).toBeInTheDocument();

    // Olkapää ulkokierto -> "Toistot / puoli"
    await selectExerciseOption(user, 'Liike', 'Olkapää ulkokierto');
    expect(screen.getByRole('slider', { name: 'Toistot / puoli' })).toBeInTheDocument();

    // Vipunosto (talja) -> "Toistot / puoli"
    await user.click(screen.getByLabelText('Liike'));
    await user.click(
      within(screen.getByRole('listbox', { name: 'Liike' })).getByRole('option', {
        name: 'Vipunosto',
      }),
    );
    await user.click(
      within(screen.getByRole('listbox', { name: 'Vipunosto vaihtoehdot' })).getByRole('option', {
        name: 'Talja',
      }),
    );
    expect(screen.getByRole('slider', { name: 'Toistot / puoli' })).toBeInTheDocument();

    // Alakroppa -> Kyykky (1-j) -> "Toistot / puoli"
    await user.click(
      within(screen.getByRole('group', { name: 'Liikeryhmä' })).getByRole('button', {
        name: 'Alakroppa',
      }),
    );
    await user.click(screen.getByLabelText('Liike'));
    await user.click(
      within(screen.getByRole('listbox', { name: 'Liike' })).getByRole('option', {
        name: 'Kyykky',
      }),
    );
    await user.click(
      within(screen.getByRole('listbox', { name: 'Kyykky vaihtoehdot' })).getByRole('option', {
        name: '1-j',
      }),
    );
    expect(screen.getByRole('slider', { name: 'Toistot / puoli' })).toBeInTheDocument();

    // Anyone can toggle "Per puoli" when creating a new exercise in Treeni
    await user.click(screen.getByRole('button', { name: '+ Uusi liike' }));
    await user.type(screen.getByLabelText('Uuden liikkeen nimi'), 'Askelkyykky');
    await user.click(
      within(screen.getByRole('group', { name: 'Uuden liikkeen ryhmä' })).getByRole('button', {
        name: 'Alakroppa',
      }),
    );
    const quickPerSideSwitch = screen.getByRole('switch', { name: 'Uuden liikkeen per puoli' });
    await user.click(quickPerSideSwitch);
    expect(quickPerSideSwitch).toHaveAttribute('aria-checked', 'true');
    await user.click(screen.getByRole('button', { name: 'Tallenna liike' }));
    expect(screen.getByRole('slider', { name: 'Toistot / puoli' })).toBeInTheDocument();

    // Admin (Joel) toggles "Per puoli" ON for Kulmasoutu in Asetukset
    await user.click(screen.getByRole('tab', { name: /Asetukset/i }));
    await user.click(screen.getByRole('button', { name: /Muokkaa liikkeen Kulmasoutu nimeä/i }));
    const perSideSwitch = screen.getByRole('switch', { name: 'Per puoli liikkeelle Kulmasoutu' });
    expect(perSideSwitch).toHaveAttribute('aria-checked', 'false');
    await user.click(perSideSwitch);
    expect(perSideSwitch).toHaveAttribute('aria-checked', 'true');
    await user.click(screen.getByRole('button', { name: /Tallenna liikkeen Kulmasoutu nimi/i }));

    expect(store.getSnapshot().exercises.find((e) => e.id === customRow.id)?.isPerSide).toBe(true);
    expect(screen.getByText(/Yläkroppa · Käsipaino \(x1\) \(kg\) · Per puoli/i)).toBeInTheDocument();

    // Back in Treeni, Kulmasoutu now shows "Toistot / puoli"
    await user.click(screen.getByRole('tab', { name: /Treeni/i }));
    await user.click(
      within(screen.getByRole('group', { name: 'Liikeryhmä' })).getByRole('button', {
        name: 'Yläkroppa',
      }),
    );
    await selectExerciseOption(user, 'Liike', 'Kulmasoutu');
    expect(screen.getByRole('slider', { name: 'Toistot / puoli' })).toBeInTheDocument();

    store.dispose();
  });

  it('renders red-shaded "Lopeta treeni" button across themes and supports Ristitalja (kg / puoli) weight type', async () => {
    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-cable-crossover-and-end-btn' });
    await store.initialize();

    localStorage.setItem('cable-crossover-user', 'lifter-joel');
    render(<App store={store} mainUserStorageKey="cable-crossover-user" />);

    await user.click(await screen.findByRole('button', { name: /Uusi treeni/i }));
    await user.click(screen.getByRole('button', { name: /Aloita treeni/i }));

    // 1. "Lopeta treeni" always carries the theme-independent red-shaded button class
    const endBtn = screen.getByRole('button', { name: /Lopeta treeni/i });
    expect(endBtn).toHaveClass('bb-btn-end-session');

    // Switch to Pink theme in Asetukset and verify "Lopeta treeni" still has bb-btn-end-session
    await user.click(screen.getByRole('tab', { name: /Asetukset/i }));
    await user.click(screen.getByRole('button', { name: /Pinkki/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('pink');
    await user.click(screen.getByRole('tab', { name: /Treeni/i }));
    expect(screen.getByRole('button', { name: /Lopeta treeni/i })).toHaveClass('bb-btn-end-session');

    // 2. Create a new Ristitalja (kg / puoli) exercise via quick-add
    await user.click(screen.getByRole('button', { name: '+ Uusi liike' }));
    await user.type(screen.getByLabelText('Uuden liikkeen nimi'), 'Ristitaljaveto');
    const quickTypeSelect = screen.getByLabelText('Uuden liikkeen tyyppi');
    expect(
      within(quickTypeSelect).getByRole('option', { name: 'Ristitalja (kg / puoli)' }),
    ).toBeInTheDocument();
    await user.selectOptions(quickTypeSelect, 'cable_crossover');
    await user.click(
      within(screen.getByRole('group', { name: 'Uuden liikkeen ryhmä' })).getByRole('button', {
        name: 'Yläkroppa',
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Tallenna liike' }));

    const createdEx = store.getSnapshot().exercises.find((e) => e.name === 'Ristitaljaveto')!;
    expect(createdEx.category).toBe('cable_crossover');

    // Weight slider shows "Paino (/ puoli)", defaults to 15 kg per puoli, and supports 3.75 kg
    const weightSlider = screen.getByRole('slider', { name: 'Paino (/ puoli)' });
    expect(weightSlider).toHaveAttribute('aria-valuetext', '15 kg per puoli');

    // Index 1 is 3.75 kg (stops: 2.5, 3.75, 5, 6.25, 7.5, 8.75, 10, 12.5, ...)
    fireEvent.change(weightSlider, { target: { value: '1' } });
    expect(weightSlider).toHaveAttribute('aria-valuetext', '3.75 kg per puoli');

    await user.click(screen.getByRole('button', { name: /Lisää sarja \(Joel\)/i }));
    expect(await screen.findByText('3.75 kg / puoli × 10 toistoa')).toBeInTheDocument();

    // Asetukset displays "Ristitalja (kg / puoli)" category label
    await user.click(screen.getByRole('tab', { name: /Asetukset/i }));
    expect(screen.getByText(/Yläkroppa · Ristitalja \(kg \/ puoli\)/i)).toBeInTheDocument();

    store.dispose();
  });

  it('supports multi-user, multi-emoji reactions on completed sessions, live sessions, and specific exercises', async () => {
    const user = userEvent.setup();
    const store = new LocalRealtimeStore({ storageKey: 'test-reactions-feature' });
    await store.initialize();

    // 1. Completed session by Julie with Penkkipunnerrus and Kyykky
    const completed = await store.createSession({
      createdBy: 'lifter-julie',
      participantIds: ['lifter-julie'],
      sessionDate: '2026-12-20',
      now: new Date(2026, 11, 20, 17, 0, 0),
    });
    await store.addSet({
      sessionId: completed.id,
      lifterId: 'lifter-julie',
      exerciseId: 'ex-bench-press',
      weightKg: 55,
      reps: 6,
      loggedBy: 'lifter-julie',
    });
    await store.addSet({
      sessionId: completed.id,
      lifterId: 'lifter-julie',
      exerciseId: 'ex-squat',
      weightKg: 80,
      reps: 5,
      loggedBy: 'lifter-julie',
    });
    await store.endSession(completed.id, new Date(2026, 11, 20, 18, 0, 0));

    // Pre-seed reactions from multiple users (Leevi & Tuomas) on the completed session and exercise
    await store.toggleReaction({
      sessionId: completed.id,
      exerciseId: null,
      lifterId: 'lifter-leevi',
      emoji: '🔥',
    });
    await store.toggleReaction({
      sessionId: completed.id,
      exerciseId: null,
      lifterId: 'lifter-tuomas',
      emoji: '🔥',
    });
    await store.toggleReaction({
      sessionId: completed.id,
      exerciseId: 'ex-squat',
      lifterId: 'lifter-leevi',
      emoji: '😮',
    });

    // 2. Active live session by Leevi with Penkkipunnerrus
    const liveLeevi = await store.createSession({
      createdBy: 'lifter-leevi',
      participantIds: ['lifter-leevi'],
    });
    await store.addSet({
      sessionId: liveLeevi.id,
      lifterId: 'lifter-leevi',
      exerciseId: 'ex-bench-press',
      weightKg: 100,
      reps: 5,
      loggedBy: 'lifter-leevi',
    });

    // Render as Joel
    localStorage.setItem('reactions-user', 'lifter-joel');
    render(<App store={store} mainUserStorageKey="reactions-user" />);

    // 3. React to Leevi's live session and exercise in LiveWorkoutsSection
    const liveSection = await screen.findByTestId('live-other-workouts-section');
    const liveSessionBar = within(liveSection).getByTestId(`session-reactions-${liveLeevi.id}`);
    await user.click(within(liveSessionBar).getByRole('button', { name: 'Lisää reaktio' }));

    // Verify all 6 required emojis are present in the picker
    for (const emoji of ['👍', '💪', '🔥', '😮', '😎', '💩']) {
      expect(
        within(liveSessionBar).getByRole('button', { name: new RegExp(emoji) }),
      ).toBeInTheDocument();
    }

    // Add 💪 and 😎 to Leevi's live session (multiple emojis from same user)
    await user.click(within(liveSessionBar).getByRole('button', { name: /💪/ }));
    expect(within(liveSessionBar).getByRole('button', { name: /💪 Hauis \(1\): Joel/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(within(liveSessionBar).getByRole('button', { name: 'Lisää reaktio' }));
    await user.click(within(liveSessionBar).getByRole('button', { name: /😎/ }));
    expect(within(liveSessionBar).getByRole('button', { name: /😎 Siisti \(1\): Joel/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // React to Leevi's specific exercise (Penkkipunnerrus) in the live session
    const liveExBar = within(liveSection).getByTestId(
      `exercise-reactions-${liveLeevi.id}-ex-bench-press`,
    );
    await user.click(within(liveExBar).getByRole('button', { name: 'Lisää reaktio' }));
    await user.click(within(liveExBar).getByRole('button', { name: /💩/ }));
    expect(within(liveExBar).getByRole('button', { name: /💩 Kakka \(1\): Joel/ })).toBeInTheDocument();

    // 4. Switch to Historia -> verify multi-user 🔥 count (2: Leevi, Tuomas) on Julie's completed session
    await user.click(screen.getByRole('tab', { name: /Historia/i }));
    const histSessionBar = await screen.findByTestId(`session-reactions-${completed.id}`);
    const firePill = within(histSessionBar).getByRole('button', {
      name: /🔥 Tuli \(2\): Leevi, Tuomas/,
    });
    expect(firePill).toHaveAttribute('aria-pressed', 'false');

    // Joel taps the existing 🔥 pill -> count increments to 3 (multi-user aggregation)
    await user.click(firePill);
    const updatedFirePill = within(histSessionBar).getByRole('button', {
      name: /🔥 Tuli \(3\): Leevi, Tuomas, Joel/,
    });
    expect(updatedFirePill).toHaveAttribute('aria-pressed', 'true');

    // Joel taps 🔥 again -> removes ONLY Joel's reaction, leaving Leevi & Tuomas intact (count back to 2)
    await user.click(updatedFirePill);
    expect(
      within(histSessionBar).getByRole('button', { name: /🔥 Tuli \(2\): Leevi, Tuomas/ }),
    ).toHaveAttribute('aria-pressed', 'false');

    // Expand Julie's session and react to Kyykky (joining Leevi's 😮) and add 👍
    await user.click(screen.getByRole('button', { name: /2026-12-20/i }));
    const histSquatBar = await screen.findByTestId(`exercise-reactions-${completed.id}-ex-squat`);
    await user.click(
      within(histSquatBar).getByRole('button', { name: /😮 Vau \(1\): Leevi/ }),
    );
    expect(
      within(histSquatBar).getByRole('button', { name: /😮 Vau \(2\): Leevi, Joel/ }),
    ).toHaveAttribute('aria-pressed', 'true');

    await user.click(within(histSquatBar).getByRole('button', { name: 'Lisää reaktio' }));
    await user.click(within(histSquatBar).getByRole('button', { name: /👍/ }));
    expect(
      within(histSquatBar).getByRole('button', { name: /👍 Peukku \(1\): Joel/ }),
    ).toBeInTheDocument();

    // 5. Verify persistence across a fresh store instance reading the same localStorage key
    const reloadedStore = new LocalRealtimeStore({ storageKey: 'test-reactions-feature' });
    await reloadedStore.initialize();
    const persisted = reloadedStore.getSnapshot().reactions;
    expect(
      persisted.filter(
        (r) => r.sessionId === completed.id && r.exerciseId === 'ex-squat' && r.emoji === '😮',
      ),
    ).toHaveLength(2);
    expect(
      persisted.some(
        (r) =>
          r.sessionId === completed.id &&
          r.exerciseId === 'ex-squat' &&
          r.lifterId === 'lifter-joel' &&
          r.emoji === '👍',
      ),
    ).toBe(true);

    reloadedStore.dispose();
    store.dispose();
  });
});

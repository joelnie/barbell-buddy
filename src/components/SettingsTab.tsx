import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Lock,
  Palette,
  Pencil,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SECONDARY_ACCENT_OPTIONS, useTheme } from '../context/ThemeContext';
import { formatTimeShort } from '../lib/dates';
import {
  EXERCISE_CATEGORY_OPTIONS,
  EXERCISE_GROUP_OPTIONS,
  getExerciseCategoryLabel,
  getExerciseGroupLabel,
  isBodyweightModeCategory,
  isPerSideExercise,
  sortExercisesAlphabetically,
} from '../lib/finnish';
import { AVATAR_COLOR_SWATCHES } from '../lib/seedData';
import type { ExerciseCategory, ExerciseGroup, ThemeMode } from '../types/models';

export function SettingsTab() {
  const { store, snapshot, mainUser, deletedSessions, requestSwitchMainUser } = useApp();
  const { theme, accent, setTheme, setAccent } = useTheme();

  // Add Lifter form
  const [newUserName, setNewUserName] = useState('');
  const [newUserColor, setNewUserColor] = useState(AVATAR_COLOR_SWATCHES[3]);
  const [userMessage, setUserMessage] = useState<string | null>(null);
  const [userError, setUserError] = useState<string | null>(null);
  const [confirmDeleteLifterId, setConfirmDeleteLifterId] = useState<string | null>(null);

  // Add / Rename / Remove Exercise form
  const [newExerciseName, setNewExerciseName] = useState('');
  const [newExerciseCategory, setNewExerciseCategory] = useState<ExerciseCategory>('barbell');
  const [newExerciseBodyGroup, setNewExerciseBodyGroup] = useState<ExerciseGroup | ''>('');
  const [newExercisePerSide, setNewExercisePerSide] = useState(false);
  const [exerciseError, setExerciseError] = useState<string | null>(null);
  const [exerciseMessage, setExerciseMessage] = useState<string | null>(null);
  const [confirmDeleteExerciseId, setConfirmDeleteExerciseId] = useState<string | null>(null);
  const [renamingExerciseId, setRenamingExerciseId] = useState<string | null>(null);
  const [renameExerciseInput, setRenameExerciseInput] = useState('');
  const [renameExerciseBodyGroup, setRenameExerciseBodyGroup] = useState<ExerciseGroup>('upper');
  const [renameExerciseCategory, setRenameExerciseCategory] =
    useState<ExerciseCategory>('barbell');
  const [renameExercisePerSide, setRenameExercisePerSide] = useState<boolean>(false);
  const [isDeletedDropdownOpen, setIsDeletedDropdownOpen] = useState<boolean>(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoreMessage, setRestoreMessage] = useState<string | null>(null);

  const isJoelAdmin = Boolean(mainUser?.isAdmin);

  useEffect(() => {
    if (!isJoelAdmin) {
      setIsDeletedDropdownOpen(false);
    }
  }, [isJoelAdmin]);

  const lifterMap = useMemo(
    () => new Map(snapshot.lifters.map((l) => [l.id, l])),
    [snapshot.lifters],
  );

  const sortedExercises = useMemo(
    () => sortExercisesAlphabetically(snapshot.exercises),
    [snapshot.exercises],
  );

  const exerciseMap = useMemo(
    () => new Map(sortedExercises.map((e) => [e.id, e])),
    [sortedExercises],
  );

  const handleAddUser = async (e: FormEvent) => {
    e.preventDefault();
    setUserError(null);
    setUserMessage(null);
    try {
      const created = await store.addLifter({
        name: newUserName,
        avatarColor: newUserColor,
      });
      setNewUserName('');
      setUserMessage(`Lisättiin ${created.name}!`);
    } catch (err) {
      setUserError(err instanceof Error ? err.message : 'Käyttäjän lisääminen epäonnistui.');
    }
  };

  const handleDeleteUser = async (targetId: string) => {
    if (!mainUser) return;
    setUserError(null);
    setUserMessage(null);
    try {
      await store.deleteLifter(targetId, mainUser.id);
      setConfirmDeleteLifterId(null);
    } catch (err) {
      setUserError(err instanceof Error ? err.message : 'Käyttäjän poistaminen epäonnistui.');
    }
  };

  const handleAddExercise = async (e: FormEvent) => {
    e.preventDefault();
    setExerciseError(null);
    setExerciseMessage(null);
    if (!newExerciseBodyGroup) {
      setExerciseError('Valitse liikkeen ryhmä (Yläkroppa, Alakroppa tai Keskikroppa).');
      return;
    }
    try {
      await store.addExercise({
        name: newExerciseName,
        category: newExerciseCategory,
        bodyGroup: newExerciseBodyGroup,
        isPerSide: newExercisePerSide ? true : undefined,
      });
      setNewExerciseName('');
      setNewExerciseBodyGroup('');
      setNewExercisePerSide(false);
    } catch (err) {
      setExerciseError(err instanceof Error ? err.message : 'Liikkeen lisääminen epäonnistui.');
    }
  };

  const handleRenameExercise = async (targetExerciseId: string) => {
    if (!mainUser) return;
    setExerciseError(null);
    setExerciseMessage(null);
    const previous = exerciseMap.get(targetExerciseId);
    const effectiveCategory =
      previous &&
      isBodyweightModeCategory(previous.category) &&
      isBodyweightModeCategory(renameExerciseCategory)
        ? previous.category
        : renameExerciseCategory;
    try {
      const updated = await store.renameExercise(
        targetExerciseId,
        renameExerciseInput,
        mainUser.id,
        renameExerciseBodyGroup,
        effectiveCategory,
        renameExercisePerSide,
      );
      setRenamingExerciseId(null);
      setRenameExerciseInput('');
      const groupChanged = previous && previous.bodyGroup !== updated.bodyGroup;
      const categoryChanged = previous && previous.category !== updated.category;
      const perSideChanged =
        previous && isPerSideExercise(previous) !== isPerSideExercise(updated);
      setExerciseMessage(
        groupChanged || categoryChanged || perSideChanged
          ? `Liike päivitetty: ${updated.name} (${getExerciseGroupLabel(updated.bodyGroup)})`
          : `Liikkeen nimi päivitetty: ${updated.name}`,
      );
    } catch (err) {
      setExerciseError(
        err instanceof Error ? err.message : 'Liikkeen muokkaus epäonnistui.',
      );
    }
  };

  const handleDeleteExercise = async (targetExerciseId: string) => {
    if (!mainUser) return;
    setExerciseError(null);
    setExerciseMessage(null);
    try {
      await store.deleteExercise(targetExerciseId, mainUser.id);
      setConfirmDeleteExerciseId(null);
    } catch (err) {
      setExerciseError(err instanceof Error ? err.message : 'Liikkeen poistaminen epäonnistui.');
    }
  };

  const themeChoices: { id: ThemeMode; label: string; subtitle: string; bgPreview: string }[] = [
    {
      id: 'light',
      label: 'Vaalea',
      subtitle: 'Raikas päivänvaloteema',
      bgPreview: '#f4f7fb',
    },
    {
      id: 'dark',
      label: 'Tumma',
      subtitle: 'Syvä salinmusta',
      bgPreview: '#090d16',
    },
    {
      id: 'pink',
      label: 'Pinkki',
      subtitle: 'Pehmeä ruusunpunainen hehku',
      bgPreview: '#fff1f5',
    },
  ];

  return (
    <div className="space-y-4">
      {/* 1. Switch Main User */}
      <section className="bb-widget p-4">
        <div className="mb-3 flex items-center gap-2">
          <Users className="h-4 w-4" style={{ color: 'var(--accent-text)' }} />
          <div>
            <h2 className="text-base font-extrabold">Vaihda pääkäyttäjää</h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Valitse kenen puhelin tämä on. Joelin tiliin vaihtaminen vaatii PIN-koodin.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          {snapshot.lifters.map((lifter) => {
            const isCurrent = mainUser?.id === lifter.id;
            return (
              <button
                key={lifter.id}
                type="button"
                aria-pressed={isCurrent}
                onClick={() => requestSwitchMainUser(lifter)}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-3 text-left transition ${
                  isCurrent ? 'bb-pill-active' : 'bb-pill-idle'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-extrabold text-white"
                    style={{ backgroundColor: lifter.avatarColor }}
                  >
                    {lifter.name.slice(0, 1).toUpperCase()}
                  </span>
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-bold">
                      <span>{lifter.name}</span>
                      {lifter.isAdmin && (
                        <span
                          className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold"
                          style={{
                            backgroundColor: 'var(--accent-soft)',
                            color: 'var(--accent-text)',
                          }}
                        >
                          <ShieldCheck className="h-3 w-3" />
                          Ylläpitäjä
                        </span>
                      )}
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {isCurrent
                        ? 'Aktiivinen tässä puhelimessa'
                        : lifter.isAdmin
                          ? 'Vaatii 4-numeroisen PIN-koodin'
                          : 'Vaihda napauttamalla'}
                    </div>
                  </div>
                </div>

                {isCurrent ? (
                  <Check className="h-4 w-4" />
                ) : lifter.isAdmin ? (
                  <Lock className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
                ) : null}
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Color Theme & Secondary App Color */}
      <section className="bb-widget p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Palette className="h-4 w-4" style={{ color: 'var(--accent-text)' }} />
          <div>
            <h2 className="text-base font-extrabold">Väriteemat ja reunukset</h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Vaihda vaalean, tumman ja pinkin teeman sekä korostusvärien välillä.
            </p>
          </div>
        </div>

        {/* Base Theme Selector */}
        <div>
          <span
            className="mb-2 block text-xs font-bold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            Sovelluksen teema
          </span>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Väriteema">
            {themeChoices.map((item) => {
              const active = theme === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTheme(item.id)}
                  className={`flex flex-col items-center rounded-xl p-2.5 text-center transition ${
                    active ? 'bb-pill-active' : 'bb-pill-idle'
                  }`}
                >
                  <span
                    className="mb-1.5 h-6 w-6 rounded-full border"
                    style={{
                      backgroundColor: item.bgPreview,
                      borderColor:
                        item.id === 'pink' ? '#ec4899' : 'var(--accent-border)',
                    }}
                  />
                  <span className="text-xs font-extrabold">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Secondary App Color (Light & Dark themes) */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span
              className="text-xs font-bold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Korostusväri
            </span>
            <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--accent-text)' }} />
          </div>

          {theme === 'pink' ? (
            <p className="bb-subcard px-3 py-2.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
              Pinkki teema käyttää pehmeitä ruusunpunaisia reunuksia automaattisesti.
              Vaihda <strong>Vaalea</strong>- tai <strong>Tumma</strong>-teemaan valitaksesi oman korostusvärin.
            </p>
          ) : (
            <div
              className="grid grid-cols-2 gap-2 sm:grid-cols-3"
              role="group"
              aria-label="Sovelluksen korostusväri"
            >
              {SECONDARY_ACCENT_OPTIONS.map((opt) => {
                const active = accent === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setAccent(opt.id)}
                    className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-bold transition ${
                      active ? 'bb-pill-active' : 'bb-pill-idle'
                    }`}
                  >
                    <span
                      className="h-4 w-4 shrink-0 rounded-full border border-black/20"
                      style={{ backgroundColor: opt.swatchHex }}
                    />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 3. Manage Users */}
      <section className="bb-widget p-4 space-y-3.5">
        <div className="flex items-center gap-2">
          <UserPlus className="h-4 w-4" style={{ color: 'var(--accent-text)' }} />
          <div>
            <h2 className="text-base font-extrabold">Hallitse käyttäjiä</h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Kuka tahansa voi lisätä uuden treenikaverin. Vain Joel voi poistaa käyttäjiä.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddUser} className="space-y-2.5">
          <div className="flex gap-2">
            <input
              type="text"
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
              placeholder="Uuden käyttäjän nimi (esim. Alex)"
              aria-label="Uuden käyttäjän nimi"
              className="bb-input flex-1 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={!newUserName.trim()}
              className="bb-btn-primary px-4 py-2 text-xs"
            >
              Lisää käyttäjä
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="mr-1 text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
              Tunnusväri:
            </span>
            {AVATAR_COLOR_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Valitse tunnusväri ${hex}`}
                onClick={() => setNewUserColor(hex)}
                className="h-5 w-5 rounded-full transition"
                style={{
                  backgroundColor: hex,
                  outline: newUserColor === hex ? '2px solid var(--text-primary)' : 'none',
                  outlineOffset: '2px',
                }}
              />
            ))}
          </div>
        </form>

        {userError && (
          <p
            role="alert"
            className="rounded-xl px-3 py-2 text-xs font-semibold"
            style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
          >
            {userError}
          </p>
        )}
        {userMessage && (
          <p className="text-xs font-semibold" style={{ color: 'var(--accent-text)' }}>
            {userMessage}
          </p>
        )}

        <div className="space-y-1.5 pt-1">
          {snapshot.lifters.map((lifter) => {
            const canDelete = isJoelAdmin && !lifter.isAdmin;
            const isConfirming = confirmDeleteLifterId === lifter.id;

            return (
              <div
                key={lifter.id}
                className="bb-subcard flex items-center justify-between px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: lifter.avatarColor }}
                  />
                  <span className="text-sm font-bold">{lifter.name}</span>
                  {lifter.isAdmin && (
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      (Ylläpitäjä)
                    </span>
                  )}
                </div>

                {canDelete && (
                  <div>
                    {isConfirming ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleDeleteUser(lifter.id)}
                          aria-label={`Vahvista käyttäjän ${lifter.name} poisto`}
                          className="rounded-lg px-2.5 py-1 text-xs font-bold text-white"
                          style={{ backgroundColor: 'var(--danger)' }}
                        >
                          Vahvista
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteLifterId(null)}
                          className="bb-pill-idle rounded-lg px-2 py-1 text-xs"
                        >
                          Peruuta
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteLifterId(lifter.id)}
                        aria-label={`Poista käyttäjä ${lifter.name}`}
                        className="rounded-lg p-1.5 transition hover:opacity-80"
                        style={{ color: 'var(--danger)' }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. Manage Exercises */}
      <section className="bb-widget p-4 space-y-3.5">
        <div className="flex items-center gap-2">
          <Dumbbell className="h-4 w-4" style={{ color: 'var(--accent-text)' }} />
          <div>
            <h2 className="text-base font-extrabold">Hallitse liikkeitä</h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Kuka tahansa voi lisätä uusia liikkeitä. Vain Joel voi muokata tai poistaa niitä.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddExercise} className="space-y-2.5">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={newExerciseName}
              onChange={(e) => setNewExerciseName(e.target.value)}
              placeholder="Liikkeen nimi (esim. Kulmasoutu)"
              aria-label="Hallittavan uuden liikkeen nimi"
              className="bb-input flex-1 px-3 py-2 text-sm"
            />
            <select
              value={newExerciseCategory}
              onChange={(e) => setNewExerciseCategory(e.target.value as ExerciseCategory)}
              aria-label="Hallittavan uuden liikkeen kategoria"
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
              aria-label="Hallittavan uuden liikkeen ryhmä"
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
              aria-label="Hallittavan uuden liikkeen per puoli"
              onClick={() => setNewExercisePerSide((v) => !v)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                newExercisePerSide ? 'bb-pill-active' : 'bb-pill-idle'
              }`}
            >
              {newExercisePerSide ? 'Per puoli: Päällä' : 'Per puoli: Pois'}
            </button>
          </div>
          <button
            type="submit"
            disabled={!newExerciseName.trim() || !newExerciseBodyGroup}
            className="bb-btn-primary w-full py-2.5 text-xs"
          >
            Lisää liike
          </button>
        </form>

        {exerciseError && (
          <p
            role="alert"
            className="rounded-xl px-3 py-2 text-xs font-semibold"
            style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
          >
            {exerciseError}
          </p>
        )}
        {exerciseMessage && (
          <p className="text-xs font-semibold" style={{ color: 'var(--accent-text)' }}>
            {exerciseMessage}
          </p>
        )}

        <div className="space-y-1.5 pt-1" data-testid="settings-exercises-list">
          {sortedExercises.map((ex) => {
            const isConfirming = confirmDeleteExerciseId === ex.id;
            const isRenaming = isJoelAdmin && renamingExerciseId === ex.id;
            const categoryLabel = getExerciseCategoryLabel(ex.category);

            if (isRenaming) {
              return (
                <form
                  key={ex.id}
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleRenameExercise(ex.id);
                  }}
                  className="bb-subcard space-y-2 p-2.5"
                >
                  <input
                    type="text"
                    value={renameExerciseInput}
                    onChange={(e) => setRenameExerciseInput(e.target.value)}
                    aria-label={`Uusi nimi liikkeelle ${ex.name}`}
                    className="bb-input w-full px-3 py-1.5 text-sm font-bold"
                    autoFocus
                  />
                  <div>
                    <label
                      htmlFor={`edit-category-${ex.id}`}
                      className="mb-1 block text-[11px] font-bold"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Painotyyppi
                    </label>
                    <select
                      id={`edit-category-${ex.id}`}
                      value={renameExerciseCategory}
                      onChange={(e) =>
                        setRenameExerciseCategory(e.target.value as ExerciseCategory)
                      }
                      aria-label={`Painotyyppi liikkeelle ${ex.name}`}
                      className="bb-input w-full px-3 py-1.5 text-xs font-semibold"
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
                      className="mb-1 block text-[11px] font-bold"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Liikeryhmä
                    </span>
                    <div
                      className="grid grid-cols-3 gap-1.5"
                      role="group"
                      aria-label={`Ryhmä liikkeelle ${ex.name}`}
                    >
                      {EXERCISE_GROUP_OPTIONS.map((group) => {
                        const active = renameExerciseBodyGroup === group.id;
                        return (
                          <button
                            key={group.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setRenameExerciseBodyGroup(group.id)}
                            className={`rounded-lg py-1.5 text-xs font-bold transition ${
                              active ? 'bb-pill-active' : 'bb-pill-idle'
                            }`}
                          >
                            {group.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span
                      className="text-[11px] font-bold"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Toistot per puoli
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={renameExercisePerSide}
                      aria-label={`Per puoli liikkeelle ${ex.name}`}
                      onClick={() => setRenameExercisePerSide((v) => !v)}
                      className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                        renameExercisePerSide ? 'bb-pill-active' : 'bb-pill-idle'
                      }`}
                    >
                      {renameExercisePerSide ? 'Per puoli: Päällä' : 'Per puoli: Pois'}
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Päivittyy myös kaikkiin aiempiin treeneihin
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="submit"
                        disabled={!renameExerciseInput.trim()}
                        aria-label={`Tallenna liikkeen ${ex.name} nimi`}
                        className="bb-btn-primary px-3 py-1.5 text-xs"
                      >
                        Tallenna
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingExerciseId(null);
                          setRenameExerciseInput('');
                          setExerciseError(null);
                        }}
                        aria-label={`Peruuta liikkeen ${ex.name} nimen muokkaus`}
                        className="bb-pill-idle rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                      >
                        Peruuta
                      </button>
                    </div>
                  </div>
                </form>
              );
            }

            return (
              <div
                key={ex.id}
                className="bb-subcard flex items-center justify-between gap-2 px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold">{ex.name}</div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {getExerciseGroupLabel(ex.bodyGroup)} · {categoryLabel}
                    {isPerSideExercise(ex) ? ' · Per puoli' : ''}
                  </div>
                </div>

                {isJoelAdmin && (
                  <div className="flex shrink-0 items-center gap-1">
                    {isConfirming ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleDeleteExercise(ex.id)}
                          aria-label={`Vahvista liikkeen ${ex.name} poisto`}
                          className="rounded-lg px-2.5 py-1 text-xs font-bold text-white"
                          style={{ backgroundColor: 'var(--danger)' }}
                        >
                          Vahvista
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteExerciseId(null)}
                          className="bb-pill-idle rounded-lg px-2 py-1 text-xs"
                        >
                          Peruuta
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteExerciseId(null);
                            setExerciseError(null);
                            setExerciseMessage(null);
                            setRenamingExerciseId(ex.id);
                            setRenameExerciseInput(ex.name);
                            setRenameExerciseBodyGroup(ex.bodyGroup);
                            setRenameExerciseCategory(
                              isBodyweightModeCategory(ex.category) ? 'bodyweight' : ex.category,
                            );
                            setRenameExercisePerSide(isPerSideExercise(ex));
                          }}
                          aria-label={`Muokkaa liikkeen ${ex.name} nimeä`}
                          className="rounded-lg p-1.5 transition hover:opacity-80"
                          style={{ color: 'var(--accent-text)' }}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingExerciseId(null);
                            setConfirmDeleteExerciseId(ex.id);
                          }}
                          aria-label={`Poista liike ${ex.name}`}
                          className="rounded-lg p-1.5 transition hover:opacity-80"
                          style={{ color: 'var(--danger)' }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. Sync Status */}
      <section className="bb-widget flex items-center justify-between p-4">
        <div>
          <div className="text-xs font-extrabold uppercase tracking-wider">
            {snapshot.mode === 'supabase' ? 'Supabase-pilvisynkronointi' : 'Paikallinen reaaliaikatila'}
          </div>
          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {snapshot.mode === 'supabase'
              ? 'Synkronoituu kaikkien treenikaverien puhelimiin Postgres Realtimen kautta.'
              : 'Synkronoituu välittömästi välilehtien välillä; lisää Supabase-asetukset pilvisynkronointia varten.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void store.refresh()}
            aria-label="Synkronoi nyt"
            className="bb-pill-idle flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Päivitä</span>
          </button>

          {snapshot.mode === 'supabase' && store.signOutCrew && (
            <button
              type="button"
              onClick={() => void store.signOutCrew?.()}
              className="rounded-xl px-3 py-2 text-xs font-bold"
              style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
            >
              Kirjaudu ulos
            </button>
          )}
        </div>
      </section>

      {/* 6. Joel (Admin) Only: Deleted Sessions Collapsible Dropdown (collapsed by default) */}
      {isJoelAdmin && (
        <section
          data-testid="deleted-sessions-section"
          aria-label="Poistetut treenit"
          className="bb-widget p-4"
        >
          <button
            type="button"
            onClick={() => setIsDeletedDropdownOpen((prev) => !prev)}
            aria-expanded={isDeletedDropdownOpen}
            className="flex w-full items-center justify-between gap-3 text-left transition hover:opacity-95"
          >
            <div className="flex min-w-0 items-center gap-2">
              <RotateCcw className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-text)' }} />
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-extrabold">Poistetut treenit</span>
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent-text)',
                  }}
                >
                  <ShieldCheck className="h-3 w-3" />
                  Ylläpitäjä
                </span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <span
                className="rounded-full px-2.5 py-0.5 text-xs font-bold"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent-text)',
                }}
              >
                {deletedSessions.length}
              </span>
              <span
                className="flex items-center gap-1 text-xs font-bold"
                style={{ color: 'var(--accent-text)' }}
              >
                <span>{isDeletedDropdownOpen ? 'Piilota' : 'Näytä'}</span>
                {isDeletedDropdownOpen ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </span>
            </div>
          </button>

          {isDeletedDropdownOpen && (
            <div
              className="mt-3.5 space-y-3 border-t pt-3.5"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Palauta historiasta poistetut treenit ja kaikki niiden sarjat.
              </p>

              {restoreError && (
                <p
                  role="alert"
                  className="rounded-xl px-3 py-2 text-xs font-semibold"
                  style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                >
                  {restoreError}
                </p>
              )}
              {restoreMessage && (
                <p className="text-xs font-semibold" style={{ color: 'var(--accent-text)' }}>
                  {restoreMessage}
                </p>
              )}

              {deletedSessions.length === 0 ? (
                <div
                  className="bb-subcard px-3.5 py-3 text-xs"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Ei poistettuja treenejä.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {deletedSessions.map((session) => {
                    const sessionSets = snapshot.sets.filter((s) => s.sessionId === session.id);
                    const participants = session.participantIds
                      .map((id) => lifterMap.get(id))
                      .filter((l): l is NonNullable<typeof l> => Boolean(l));
                    const uniqueExercises = Array.from(
                      new Set(
                        sessionSets
                          .map((s) => exerciseMap.get(s.exerciseId)?.name)
                          .filter((n): n is string => Boolean(n)),
                      ),
                    );

                    return (
                      <div
                        key={session.id}
                        data-testid={`deleted-session-card-${session.id}`}
                        className="bb-subcard flex items-center justify-between gap-3 p-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-extrabold">{session.sessionDate}</span>
                            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              {formatTimeShort(session.startedAt)}
                            </span>
                            <span
                              className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                              style={{
                                backgroundColor: 'var(--bg-surface)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              {sessionSets.length} {sessionSets.length === 1 ? 'sarja' : 'sarjaa'}
                            </span>
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            {participants.map((p) => (
                              <span
                                key={p.id}
                                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                                style={{
                                  backgroundColor: 'var(--bg-surface)',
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
                          </div>

                          {uniqueExercises.length > 0 && (
                            <p
                              className="mt-1 truncate text-[11px]"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {uniqueExercises.join(' · ')}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={async () => {
                            if (!mainUser) return;
                            setRestoreError(null);
                            setRestoreMessage(null);
                            try {
                              await store.restoreSession(session.id, mainUser.id);
                              setRestoreMessage(`Palautettiin treeni ${session.sessionDate}!`);
                            } catch (err) {
                              setRestoreError(
                                err instanceof Error
                                  ? err.message
                                  : 'Treenin palauttaminen epäonnistui.',
                              );
                            }
                          }}
                          aria-label={`Palauta treeni ${session.sessionDate}`}
                          className="bb-btn-primary flex shrink-0 items-center gap-1.5 px-3 py-2 text-xs"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Palauta</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

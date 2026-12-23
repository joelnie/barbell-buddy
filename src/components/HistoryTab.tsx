import { useMemo, useState } from 'react';
import { CalendarClock, ChevronDown, ChevronUp, Dumbbell, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatTimeShort } from '../lib/dates';
import { groupWorkoutSets } from '../lib/exerciseGrouping';
import { ReactionBar } from './ReactionBar';
import { WorkoutSetRow } from './WorkoutSetRow';

export function HistoryTab() {
  const { store, snapshot, mainUser, completedSessions } = useApp();
  const [lifterFilter, setLifterFilter] = useState<string>('all');
  const [expandedSessionIds, setExpandedSessionIds] = useState<Set<string>>(() => new Set());
  const [confirmDeleteSessionId, setConfirmDeleteSessionId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const lifterMap = useMemo(
    () => new Map(snapshot.lifters.map((l) => [l.id, l])),
    [snapshot.lifters],
  );

  const exerciseMap = useMemo(
    () => new Map(snapshot.exercises.map((e) => [e.id, e])),
    [snapshot.exercises],
  );

  const filteredSessions = useMemo(() => {
    if (lifterFilter === 'all') return completedSessions;
    return completedSessions.filter(
      (s) =>
        s.participantIds.includes(lifterFilter) ||
        snapshot.sets.some((set) => set.sessionId === s.id && set.lifterId === lifterFilter),
    );
  }, [completedSessions, lifterFilter, snapshot.sets]);

  const toggleExpand = (sessionId: string) => {
    setExpandedSessionIds((prev) => {
      const next = new Set(prev);
      if (next.has(sessionId)) {
        next.delete(sessionId);
      } else {
        next.add(sessionId);
      }
      return next;
    });
  };

  return (
    <div className="space-y-4">
      <section className="pt-2">
        <div className="flex items-center justify-between">
          <h2 className="text-display font-bold">Aiemmat treenit</h2>
          <span className="rounded-full bg-elevated px-3 py-1 text-sm font-bold text-secondary tabular-nums">
            {filteredSessions.length}
          </span>
        </div>

        {/* Lifter Filter Pills */}
        <div
          className="mt-4 flex flex-wrap gap-1"
          role="group"
          aria-label="Suodata treenejä treenaajan mukaan"
        >
          <button
            type="button"
            onClick={() => setLifterFilter('all')}
            aria-pressed={lifterFilter === 'all'}
            className={`rounded-xl px-2 text-xs font-bold transition-colors ${
              lifterFilter === 'all' ? 'bb-pill-active' : 'bb-pill-idle'
            }`}
          >
            Kaikki
          </button>
          {snapshot.lifters.map((lifter) => (
            <button
              key={lifter.id}
              type="button"
              onClick={() => setLifterFilter(lifter.id)}
              aria-pressed={lifterFilter === lifter.id}
              className={`inline-flex items-center gap-1 rounded-xl px-2 text-xs font-bold transition-colors ${
                lifterFilter === lifter.id ? 'bb-pill-active' : 'bb-pill-idle'
              }`}
            >
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: lifter.avatarColor }}
              />
              {lifter.name}
            </button>
          ))}
        </div>
      </section>

      {deleteError && (
        <p
          role="alert"
          className="rounded-xl px-3 py-2 text-xs font-bold"
          style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
        >
          {deleteError}
        </p>
      )}

      {filteredSessions.length === 0 ? (
        <section className="bb-widget flex flex-col items-center p-8 text-center">
          <CalendarClock className="mb-3 size-8 text-highlight" aria-hidden="true" />
          <h3 className="text-base font-bold">Ei vielä valmiita treenejä</h3>
          <p className="mt-2 text-sm text-muted">
            {lifterFilter === 'all'
              ? 'Aloita treeni Treeni-välilehdeltä. Se ilmestyy tänne, kun lopetat treenin tai se tallentuu klo 23.59.'
              : 'Kokeile toista treenaajaa tai valitse Kaikki.'}
          </p>
        </section>
      ) : (
        <div className="space-y-3">
          {filteredSessions.map((session) => {
            const isExpanded = expandedSessionIds.has(session.id);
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

            const groups = isExpanded ? groupWorkoutSets(sessionSets, session.participantIds) : [];

            const isConfirmingDelete = confirmDeleteSessionId === session.id;

            return (
              <article key={session.id} className="bb-widget overflow-hidden">
                <div className="flex items-center gap-1 p-4 pr-2">
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => toggleExpand(session.id)}
                    className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 tabular-nums">
                        <time dateTime={session.sessionDate} className="text-base font-bold">
                          {session.sessionDate}
                        </time>
                        <span className="text-xs text-muted">
                          {formatTimeShort(session.startedAt)}
                        </span>
                        <span className="text-xs font-bold text-highlight">
                          {sessionSets.length} {sessionSets.length === 1 ? 'sarja' : 'sarjaa'}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                        {participants.map((p) => (
                          <span
                            key={p.id}
                            className="inline-flex items-center gap-1 text-xs font-bold text-secondary"
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: p.avatarColor }}
                            />
                            {p.name}
                          </span>
                        ))}
                      </div>

                      {!isExpanded && uniqueExercises.length > 0 && (
                        <p className="mt-2 truncate text-sm text-muted">
                          {uniqueExercises.join(' · ')}
                        </p>
                      )}
                    </div>

                    <div className="text-muted">
                      {isExpanded ? (
                        <ChevronUp className="h-5 w-5" />
                      ) : (
                        <ChevronDown className="h-5 w-5" />
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDeleteError(null);
                      setConfirmDeleteSessionId((prev) =>
                        prev === session.id ? null : session.id,
                      );
                    }}
                    aria-label="Poista treeni"
                    title="Poista treeni"
                    className="bb-icon-button"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="px-4 pb-3">
                  <ReactionBar
                    sessionId={session.id}
                    reactions={snapshot.reactions}
                    lifterMap={lifterMap}
                    currentLifterId={mainUser?.id ?? null}
                    targetLabel={`treeni ${session.sessionDate}`}
                    onToggle={(emoji) => {
                      if (!mainUser) return;
                      return store.toggleReaction({
                        sessionId: session.id,
                        exerciseId: null,
                        lifterId: mainUser.id,
                        emoji,
                      });
                    }}
                  />
                </div>

                {isConfirmingDelete && (
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--danger-soft)',
                    }}
                  >
                    <span className="text-xs font-bold" style={{ color: 'var(--danger)' }}>
                      Oletko varma? Poistetaanko treeni historiasta?
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          setDeleteError(null);
                          try {
                            await store.deleteSession(session.id);
                            setConfirmDeleteSessionId(null);
                          } catch (err) {
                            setDeleteError(
                              err instanceof Error
                                ? err.message
                                : 'Treenin poistaminen epäonnistui.',
                            );
                          }
                        }}
                        className="bb-btn-danger px-4 text-sm"
                      >
                        Poista
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSessionId(null)}
                        className="bb-pill-idle rounded-lg px-3 py-2 text-xs font-bold"
                      >
                        Peruuta
                      </button>
                    </div>
                  </div>
                )}

                {isExpanded && (
                  <div className="space-y-4 border-t border-subtle px-4 pt-4 pb-2">
                    {groups.length === 0 ? (
                      <div
                        className="flex items-center gap-2 py-2 text-xs"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <Dumbbell className="h-4 w-4" />
                        <span>Tähän treeniin ei kirjattu sarjoja.</span>
                      </div>
                    ) : (
                      groups.map((g) => {
                        const ex = exerciseMap.get(g.exerciseId);
                        const perLifterCounter = new Map<string, number>();

                        return (
                          <div key={g.exerciseId}>
                            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                              <h4 className="text-sm font-bold text-highlight">
                                {ex?.name ?? 'Poistettu liike'}
                              </h4>
                              <ReactionBar
                                sessionId={session.id}
                                exerciseId={g.exerciseId}
                                reactions={snapshot.reactions}
                                lifterMap={lifterMap}
                                currentLifterId={mainUser?.id ?? null}
                                targetLabel={`${ex?.name ?? 'Liike'} (${session.sessionDate})`}
                                compact
                                onToggle={(emoji) => {
                                  if (!mainUser) return;
                                  return store.toggleReaction({
                                    sessionId: session.id,
                                    exerciseId: g.exerciseId,
                                    lifterId: mainUser.id,
                                    emoji,
                                  });
                                }}
                              />
                            </div>
                            <div className="divide-y divide-subtle">
                              {g.sets.map((s) => {
                                const num = (perLifterCounter.get(s.lifterId) ?? 0) + 1;
                                perLifterCounter.set(s.lifterId, num);
                                const lifter = lifterMap.get(s.lifterId);

                                return (
                                  <WorkoutSetRow
                                    key={s.id}
                                    set={s}
                                    number={num}
                                    lifter={lifter}
                                    exercise={ex}
                                  />
                                );
                              })}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

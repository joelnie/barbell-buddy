import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Clock, Dumbbell, Eye } from 'lucide-react';
import { formatTimeShort } from '../lib/dates';
import { groupWorkoutSets } from '../lib/exerciseGrouping';
import type {
  Exercise,
  Lifter,
  ReactionEmoji,
  WorkoutReaction,
  WorkoutSession,
  WorkoutSet,
} from '../types/models';
import { ReactionBar } from './ReactionBar';
import { WorkoutSetRow } from './WorkoutSetRow';

export interface LiveWorkoutsSectionProps {
  sessions: WorkoutSession[];
  sets: WorkoutSet[];
  reactions: WorkoutReaction[];
  lifterMap: Map<string, Lifter>;
  exerciseMap: Map<string, Exercise>;
  currentLifterId: string | null;
  onToggleReaction: (sessionId: string, exerciseId: string | null, emoji: ReactionEmoji) => void | Promise<void>;
  defaultExpanded: boolean;
}

export function LiveWorkoutsSection({
  sessions,
  sets,
  reactions,
  lifterMap,
  exerciseMap,
  currentLifterId,
  onToggleReaction,
  defaultExpanded,
}: LiveWorkoutsSectionProps) {
  const [isExpanded, setIsExpanded] = useState<boolean>(defaultExpanded);

  useEffect(() => {
    setIsExpanded(defaultExpanded);
  }, [defaultExpanded]);

  if (sessions.length === 0) {
    return null;
  }

  return (
    <section
      data-testid="live-other-workouts-section"
      aria-label="Muiden käynnissä olevat treenit"
      className="bb-widget p-4"
    >
      <button
        type="button"
        onClick={() => setIsExpanded((prev) => !prev)}
        aria-expanded={isExpanded}
        className="flex w-full items-center justify-between gap-3 text-left transition hover:opacity-95"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-base font-bold">Käynnissä nyt</span>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-highlight">
              <span className="size-2 animate-pulse rounded-full bg-[var(--accent)]" />
              LIVE
            </span>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
            <span className="inline-flex items-center gap-1">
              <Eye className="size-4" />
              Vain luku
            </span>
            <span>
              · {sessions.length} {sessions.length === 1 ? 'treeni' : 'treeniä'}
            </span>
          </p>
        </div>

        <div
          className="flex shrink-0 items-center gap-1 text-xs font-bold"
          style={{ color: 'var(--accent-text)' }}
        >
          <span>{isExpanded ? 'Piilota' : 'Näytä'}</span>
          {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </div>
      </button>

      {isExpanded && (
        <div className="mt-4 space-y-4">
          {sessions.map((session) => {
            const participants = session.participantIds
              .map((id) => lifterMap.get(id))
              .filter((l): l is NonNullable<typeof l> => Boolean(l));
            const sessionSets = sets.filter((s) => s.sessionId === session.id);
            const startTime = formatTimeShort(session.startedAt);

            const exerciseGroups = groupWorkoutSets(sessionSets, session.participantIds);

            return (
              <article
                key={session.id}
                data-testid={`live-session-card-${session.id}`}
                className="space-y-3 border-t border-subtle pt-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {participants.map((p) => (
                        <span
                          key={p.id}
                          className="inline-flex items-center gap-1 text-sm font-bold"
                        >
                          <span
                            className="size-2 shrink-0 rounded-full"
                            style={{ backgroundColor: p.avatarColor }}
                          />
                          {p.name}
                        </span>
                      ))}
                    </div>

                    <div
                      className="mt-2 flex flex-wrap items-center gap-2 text-xs"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <Clock className="h-3 w-3 shrink-0" />
                      <span>{session.sessionDate}</span>
                      {startTime && (
                        <>
                          <span>·</span>
                          <span>Alkoi klo {startTime}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <span className="shrink-0 rounded-full bg-elevated px-3 py-1 text-xs font-bold tabular-nums">
                    {sessionSets.length} {sessionSets.length === 1 ? 'sarja' : 'sarjaa'}
                  </span>
                </div>

                <ReactionBar
                  sessionId={session.id}
                  reactions={reactions}
                  lifterMap={lifterMap}
                  currentLifterId={currentLifterId}
                  targetLabel={`käynnissä oleva treeni ${session.sessionDate}`}
                  onToggle={(emoji) => onToggleReaction(session.id, null, emoji)}
                />

                {exerciseGroups.length === 0 ? (
                  <div
                    className="flex items-center gap-2 rounded-xl px-3 py-3 text-xs"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <Dumbbell className="h-4 w-4 shrink-0" />
                    <span>Ei vielä kirjattuja sarjoja — uudet sarjat päivittyvät tähän heti.</span>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {exerciseGroups.map((group) => {
                      const ex = exerciseMap.get(group.exerciseId);
                      const perLifterCounter = new Map<string, number>();

                      return (
                        <div key={group.exerciseId}>
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <h4 className="text-sm font-bold text-highlight">
                              {ex?.name ?? 'Liike'}
                            </h4>
                            <span className="shrink-0 text-xs text-muted">
                              {group.sets.length} {group.sets.length === 1 ? 'sarja' : 'sarjaa'}
                            </span>
                          </div>

                          <div className="mb-1.5">
                            <ReactionBar
                              sessionId={session.id}
                              exerciseId={group.exerciseId}
                              reactions={reactions}
                              lifterMap={lifterMap}
                              currentLifterId={currentLifterId}
                              targetLabel={`${ex?.name ?? 'Liike'} (käynnissä oleva treeni)`}
                              compact
                              onToggle={(emoji) => onToggleReaction(session.id, group.exerciseId, emoji)}
                            />
                          </div>

                          <div className="divide-y divide-subtle">
                            {group.sets.map((s) => {
                              const setNum = (perLifterCounter.get(s.lifterId) ?? 0) + 1;
                              perLifterCounter.set(s.lifterId, setNum);
                              const lifter = lifterMap.get(s.lifterId);
                              const logger =
                                s.loggedBy && s.loggedBy !== s.lifterId
                                  ? lifterMap.get(s.loggedBy)
                                  : undefined;

                              return (
                                <WorkoutSetRow
                                  key={s.id}
                                  set={s}
                                  number={setNum}
                                  lifter={lifter}
                                  logger={logger}
                                  exercise={ex}
                                />
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

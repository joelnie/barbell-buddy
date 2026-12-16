import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { formatTimeShort } from '../lib/dates';
import type { Exercise, WorkoutSession, WorkoutSet } from '../types/models';
import { SetValues } from './WorkoutSetRow';

interface DayExerciseSetsProps {
  exercise?: Exercise;
  sets: WorkoutSet[];
  sessions: WorkoutSession[];
}

export function DayExerciseSets({ exercise, sets, sessions }: DayExerciseSetsProps) {
  const [open, setOpen] = useState(false);
  const bySession = new Map<string, WorkoutSet[]>();
  for (const set of sets) {
    const rows = bySession.get(set.sessionId);
    if (rows) rows.push(set);
    else bySession.set(set.sessionId, [set]);
  }

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-2 text-left text-sm font-bold"
      >
        <span className="min-w-0 flex-1">{exercise?.name ?? 'Poistettu liike'}</span>
        <span className="shrink-0 text-xs font-normal text-muted">
          {sets.length} {sets.length === 1 ? 'sarja' : 'sarjaa'}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`size-4 text-muted transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open &&
        Array.from(bySession, ([id, rows]) => {
          const session = sessions.find((s) => s.id === id);
          return (
            <div key={id} className="mb-2 rounded-xl bg-surface px-3 py-1">
              {bySession.size > 1 && session && (
                <p className="pt-1 text-xs text-muted">
                  Treeni klo {formatTimeShort(session.startedAt)}
                </p>
              )}
              <ol className="divide-y divide-subtle">
                {rows.map((set, index) => (
                  <li key={set.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="text-muted">#{index + 1}</span>
                    <SetValues set={set} exercise={exercise} />
                  </li>
                ))}
              </ol>
            </div>
          );
        })}
    </div>
  );
}

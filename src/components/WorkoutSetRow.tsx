import type { ReactNode } from 'react';
import { formatSetSummary } from '../lib/metrics';
import type { Exercise, Lifter, WorkoutSet } from '../types/models';

interface WorkoutSetRowProps {
  set: WorkoutSet;
  number: number;
  exercise?: Exercise;
  lifter?: Lifter;
  logger?: Lifter;
  children?: ReactNode;
}

export function SetValues({ set, exercise }: { set: WorkoutSet; exercise?: Exercise }) {
  return (
    <p className="text-sm font-bold tracking-tight tabular-nums">
      {formatSetSummary(set, exercise)} {set.reps === 1 ? 'toisto' : 'toistoa'}
    </p>
  );
}

export function WorkoutSetRow({
  set,
  number,
  exercise,
  lifter,
  logger,
  children,
}: WorkoutSetRowProps) {
  return (
    <div className="flex items-center gap-2 py-2 tabular-nums">
      <div
        className={`min-w-0 flex-1 ${children ? 'space-y-1' : 'flex flex-wrap items-center justify-between gap-1'}`}
      >
        <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
          <span
            className="size-2 shrink-0 rounded-full"
            style={{ background: lifter?.avatarColor ?? 'currentColor' }}
          />
          <span className="font-bold text-secondary">{lifter?.name ?? 'Tuntematon'}</span>
          <span>#{number}</span>
          {logger && logger.id !== set.lifterId && <span>(kirjasi {logger.name})</span>}
        </div>
        <SetValues set={set} exercise={exercise} />
      </div>
      {children}
    </div>
  );
}

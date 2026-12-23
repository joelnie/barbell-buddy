import { useMemo, useState } from 'react';
import { SmilePlus } from 'lucide-react';
import { groupReactionsByEmoji, REACTION_OPTIONS } from '../lib/reactions';
import type { Lifter, ReactionEmoji, WorkoutReaction } from '../types/models';

export interface ReactionBarProps {
  sessionId: string;
  exerciseId?: string | null;
  reactions: WorkoutReaction[];
  lifterMap: Map<string, Lifter>;
  currentLifterId: string | null;
  onToggle: (emoji: ReactionEmoji) => void | Promise<void>;
  targetLabel: string;
  compact?: boolean;
}

export function ReactionBar({
  sessionId,
  exerciseId = null,
  reactions,
  lifterMap,
  currentLifterId,
  onToggle,
  targetLabel,
  compact = false,
}: ReactionBarProps) {
  const [pickerOpen, setPickerOpen] = useState(false);

  const normalizedExerciseId = exerciseId ?? null;

  const grouped = useMemo(() => {
    const matching = reactions.filter(
      (r) => r.sessionId === sessionId && (r.exerciseId ?? null) === normalizedExerciseId,
    );
    return groupReactionsByEmoji(matching, lifterMap, currentLifterId);
  }, [reactions, sessionId, normalizedExerciseId, lifterMap, currentLifterId]);

  const activeByCurrentUser = useMemo(() => {
    const set = new Set<ReactionEmoji>();
    for (const g of grouped) {
      if (g.reactedByCurrentUser) set.add(g.emoji);
    }
    return set;
  }, [grouped]);

  const handleToggle = (emoji: ReactionEmoji, closePicker: boolean) => {
    if (!currentLifterId) return;
    void onToggle(emoji);
    if (closePicker) {
      setPickerOpen(false);
    }
  };

  return (
    <div
      className="space-y-2"
      aria-label={`Reaktiot: ${targetLabel}`}
      data-testid={
        normalizedExerciseId
          ? `exercise-reactions-${sessionId}-${normalizedExerciseId}`
          : `session-reactions-${sessionId}`
      }
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        {grouped.map((group) => {
          const reactorNames = group.reactors.map((l) => l.name).join(', ');
          const tooltip = reactorNames ? `${group.label}: ${reactorNames}` : group.label;

          return (
            <button
              key={group.emoji}
              type="button"
              disabled={!currentLifterId}
              aria-pressed={group.reactedByCurrentUser}
              aria-label={`${group.emoji} ${group.label} (${group.count})${
                reactorNames ? `: ${reactorNames}` : ''
              }`}
              title={tooltip}
              onClick={() => handleToggle(group.emoji, false)}
              className={`bb-reaction-chip inline-flex items-center gap-1 rounded-full px-2.5 text-xs font-bold tabular-nums transition-colors ${
                group.reactedByCurrentUser ? 'bb-pill-active' : 'bb-pill-idle'
              }`}
            >
              <span aria-hidden="true" className="text-sm leading-none">
                {group.emoji}
              </span>
              <span>{group.count}</span>
              {group.reactors.length > 0 && (
                <span className="inline-flex items-center -space-x-1 pl-0.5" aria-hidden="true">
                  {group.reactors.slice(0, 4).map((reactor) => (
                    <span
                      key={reactor.id}
                      className="size-2 rounded-full ring-1 ring-[var(--bg-surface)]"
                      style={{ backgroundColor: reactor.avatarColor }}
                    />
                  ))}
                </span>
              )}
            </button>
          );
        })}

        {currentLifterId && (
          <button
            type="button"
            aria-expanded={pickerOpen}
            aria-label="Lisää reaktio"
            title={`Lisää reaktio: ${targetLabel}`}
            onClick={() => setPickerOpen((open) => !open)}
            className={`bb-reaction-chip inline-flex items-center gap-1 rounded-full px-2.5 text-xs font-bold transition-colors ${
              pickerOpen ? 'bb-pill-active' : 'bb-pill-idle text-muted'
            }`}
          >
            <SmilePlus className="size-3.5 shrink-0" aria-hidden="true" />
            {!compact && grouped.length === 0 && <span>Reagoi</span>}
          </button>
        )}
      </div>

      {pickerOpen && currentLifterId && (
        <div
          className="bb-reaction-picker space-y-2 rounded-2xl border border-subtle bg-elevated p-2"
          role="group"
          aria-label="Valitse reaktio"
        >
          <div className="flex flex-wrap items-center gap-1">
            {REACTION_OPTIONS.map((opt) => {
              const isSelected = activeByCurrentUser.has(opt.emoji);
              return (
                <button
                  key={opt.emoji}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={`${opt.emoji} ${opt.label}`}
                  title={opt.label}
                  onClick={() => handleToggle(opt.emoji, true)}
                  className={`bb-reaction-option inline-flex items-center justify-center rounded-xl text-base transition-transform active:scale-95 ${
                    isSelected ? 'bb-pill-active' : 'bb-pill-idle'
                  }`}
                >
                  <span aria-hidden="true">{opt.emoji}</span>
                </button>
              );
            })}
          </div>

          {grouped.length > 0 && (
            <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-subtle pt-1.5 text-xs text-muted">
              {grouped.map((group) => (
                <span key={group.emoji} className="inline-flex items-center gap-1">
                  <span aria-hidden="true">{group.emoji}</span>
                  <span>{group.reactors.map((l) => l.name).join(', ')}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, ChevronsUpDown, X } from 'lucide-react';
import {
  buildExerciseMenuEntries,
  type ExerciseMenuEntry,
} from '../lib/exerciseGrouping';
import type { Exercise } from '../types/models';

interface GroupedExerciseSelectorProps {
  id: string;
  ariaLabel: string;
  exercises: readonly Exercise[];
  selectedExerciseId: string;
  onSelect: (exerciseId: string) => void;
  emptyLabel?: string;
}

export function GroupedExerciseSelector({
  id,
  ariaLabel,
  exercises,
  selectedExerciseId,
  onSelect,
  emptyLabel = 'Ei liikkeitä tässä ryhmässä',
}: GroupedExerciseSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeGroupKey, setActiveGroupKey] = useState<string | null>(null);

  const entries = useMemo(() => buildExerciseMenuEntries(exercises), [exercises]);

  const selectedExercise = useMemo(
    () => exercises.find((ex) => ex.id === selectedExerciseId) ?? exercises[0],
    [exercises, selectedExerciseId],
  );

  const activeGroup = useMemo(() => {
    if (!activeGroupKey) return null;
    const found = entries.find(
      (entry): entry is Extract<ExerciseMenuEntry, { kind: 'group' }> =>
        entry.kind === 'group' && entry.key === activeGroupKey,
    );
    return found ?? null;
  }, [entries, activeGroupKey]);

  const isDisabled = exercises.length === 0;

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      if (activeGroupKey !== null) {
        setActiveGroupKey(null);
      } else {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, activeGroupKey]);

  const openMenu = () => {
    if (isDisabled) return;
    setActiveGroupKey(null);
    setIsOpen(true);
  };

  const closeMenu = () => {
    setIsOpen(false);
    setActiveGroupKey(null);
  };

  const handleChooseExercise = (exerciseId: string) => {
    onSelect(exerciseId);
    closeMenu();
  };

  return (
    <>
      <button
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        disabled={isDisabled}
        data-selected-exercise-id={selectedExercise?.id ?? ''}
        onClick={openMenu}
        className="bb-input flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm font-bold disabled:opacity-60"
      >
        <span className="truncate">{selectedExercise?.name ?? emptyLabel}</span>
        <ChevronsUpDown
          className="h-4 w-4 shrink-0"
          style={{ color: 'var(--text-muted)' }}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.45)', backdropFilter: 'blur(4px)' }}
          onClick={closeMenu}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={activeGroup ? activeGroup.baseName : ariaLabel}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[75dvh] w-full max-w-sm flex-col overflow-hidden rounded-2xl shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1.5px solid var(--border-subtle)',
            }}
          >
            {activeGroup ? (
              <>
                <div
                  className="flex items-center justify-between gap-2 px-3 py-2.5"
                  style={{ borderBottom: '1px solid var(--border-subtle)' }}
                >
                  <button
                    type="button"
                    onClick={() => setActiveGroupKey(null)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold transition"
                    style={{ color: 'var(--accent-text)' }}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>Takaisin</span>
                  </button>
                  <span className="truncate text-sm font-extrabold">
                    {activeGroup.baseName}
                  </span>
                  <button
                    type="button"
                    aria-label="Sulje"
                    onClick={closeMenu}
                    className="rounded-lg p-1 transition"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div
                  role="listbox"
                  aria-label={`${activeGroup.baseName} vaihtoehdot`}
                  className="overflow-y-auto p-1.5"
                >
                  {activeGroup.variants.map((variant) => {
                    const isSelected = variant.exercise.id === selectedExercise?.id;
                    return (
                      <button
                        key={variant.exercise.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => handleChooseExercise(variant.exercise.id)}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-3 text-left text-sm font-semibold transition"
                        style={
                          isSelected
                            ? {
                                backgroundColor: 'var(--accent-soft)',
                                color: 'var(--accent-text)',
                              }
                            : { color: 'var(--text-primary)' }
                        }
                      >
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                          {isSelected && <Check className="h-4 w-4" />}
                        </span>
                        <span className="flex-1 truncate">{variant.label}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <>
                <div
                  className="flex items-center justify-between gap-2 px-4 py-2.5"
                  style={{ borderBottom: '1px solid var(--border-subtle)' }}
                >
                  <span
                    className="text-xs font-bold uppercase tracking-wider"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Valitse liike
                  </span>
                  <button
                    type="button"
                    aria-label="Sulje"
                    onClick={closeMenu}
                    className="rounded-lg p-1 transition"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div role="listbox" aria-label={ariaLabel} className="overflow-y-auto p-1.5">
                  {entries.map((entry) => {
                    if (entry.kind === 'single') {
                      const isSelected = entry.exercise.id === selectedExercise?.id;
                      return (
                        <button
                          key={entry.exercise.id}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => handleChooseExercise(entry.exercise.id)}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-3 text-left text-sm font-semibold transition"
                          style={
                            isSelected
                              ? {
                                  backgroundColor: 'var(--accent-soft)',
                                  color: 'var(--accent-text)',
                                }
                              : { color: 'var(--text-primary)' }
                          }
                        >
                          <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                            {isSelected && <Check className="h-4 w-4" />}
                          </span>
                          <span className="flex-1 truncate">{entry.baseName}</span>
                        </button>
                      );
                    }

                    const activeVariant = entry.variants.find(
                      (v) => v.exercise.id === selectedExercise?.id,
                    );
                    const isGroupSelected = Boolean(activeVariant);

                    return (
                      <button
                        key={entry.key}
                        type="button"
                        role="option"
                        aria-selected={isGroupSelected}
                        aria-haspopup="listbox"
                        onClick={() => setActiveGroupKey(entry.key)}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-3 text-left text-sm font-semibold transition"
                        style={
                          isGroupSelected
                            ? {
                                backgroundColor: 'var(--accent-soft)',
                                color: 'var(--accent-text)',
                              }
                            : { color: 'var(--text-primary)' }
                        }
                      >
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                          {isGroupSelected && <Check className="h-4 w-4" />}
                        </span>
                        <span className="flex-1 truncate">{entry.baseName}</span>
                        {activeVariant && (
                          <span
                            className="rounded-md px-1.5 py-0.5 text-[11px] font-bold"
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            {activeVariant.label}
                          </span>
                        )}
                        <ChevronRight
                          className="h-4 w-4 shrink-0"
                          style={{ color: 'var(--text-muted)' }}
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

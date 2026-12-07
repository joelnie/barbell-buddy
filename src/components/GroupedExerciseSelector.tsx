import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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

type StepDirection = 'none' | 'forward' | 'back';

const CLOSE_ANIMATION_MS = 180;
const TRIGGER_PULSE_MS = 480;

export function GroupedExerciseSelector({
  id,
  ariaLabel,
  exercises,
  selectedExerciseId,
  onSelect,
  emptyLabel = 'Ei liikkeitä tässä ryhmässä',
}: GroupedExerciseSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [activeGroupKey, setActiveGroupKey] = useState<string | null>(null);
  const [stepDirection, setStepDirection] = useState<StepDirection>('none');
  const [justSelectedId, setJustSelectedId] = useState<string | null>(null);
  const [triggerPulseKey, setTriggerPulseKey] = useState(0);

  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rootListScrollRef = useRef<HTMLDivElement | null>(null);
  const savedRootScrollTopRef = useRef(0);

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
  const isMenuInteractive = isOpen && !isClosing;

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    };
  }, []);

  // Lock background page scroll (including iOS rubber-band / touch scroll-through) while menu is open
  useEffect(() => {
    if (!isOpen) return;
    const scrollY = window.scrollY;
    const html = document.documentElement;
    const body = document.body;

    const prevHtmlOverflow = html.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyPosition = body.style.position;
    const prevBodyTop = body.style.top;
    const prevBodyLeft = body.style.left;
    const prevBodyRight = body.style.right;
    const prevBodyWidth = body.style.width;
    const prevBodyOverscroll = body.style.overscrollBehavior;

    html.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    body.style.overscrollBehavior = 'none';

    return () => {
      html.style.overflow = prevHtmlOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overflow = prevBodyOverflow;
      body.style.position = prevBodyPosition;
      body.style.top = prevBodyTop;
      body.style.left = prevBodyLeft;
      body.style.right = prevBodyRight;
      body.style.width = prevBodyWidth;
      body.style.overscrollBehavior = prevBodyOverscroll;
      if (scrollY > 0 && typeof window.scrollTo === 'function') {
        window.scrollTo(0, scrollY);
      }
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isMenuInteractive) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      if (activeGroupKey !== null) {
        setStepDirection('back');
        setActiveGroupKey(null);
      } else {
        closeMenu();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMenuInteractive, activeGroupKey]);

  // Restore root list scroll position when navigating back from a variant sub-step
  useLayoutEffect(() => {
    if (isOpen && activeGroup === null && rootListScrollRef.current) {
      rootListScrollRef.current.scrollTop = savedRootScrollTopRef.current;
    }
  }, [isOpen, activeGroup]);

  const openMenu = () => {
    if (isDisabled) return;
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    savedRootScrollTopRef.current = 0;
    setIsClosing(false);
    setJustSelectedId(null);
    setStepDirection('none');
    setActiveGroupKey(null);
    setIsOpen(true);
  };

  const closeMenu = () => {
    if (!isOpen || isClosing) return;
    setIsClosing(true);
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      setIsOpen(false);
      setIsClosing(false);
      setActiveGroupKey(null);
      setStepDirection('none');
      setJustSelectedId(null);
    }, CLOSE_ANIMATION_MS);
  };

  const handleOpenGroup = (groupKey: string) => {
    savedRootScrollTopRef.current = rootListScrollRef.current?.scrollTop ?? 0;
    setStepDirection('forward');
    setActiveGroupKey(groupKey);
  };

  const handleBackToRoot = () => {
    setStepDirection('back');
    setActiveGroupKey(null);
  };

  const handleChooseExercise = (exerciseId: string) => {
    onSelect(exerciseId);
    setJustSelectedId(exerciseId);
    setTriggerPulseKey((k) => k + 1);
    if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = setTimeout(() => {
      pulseTimerRef.current = null;
      setTriggerPulseKey(0);
    }, TRIGGER_PULSE_MS);
    closeMenu();
  };

  const stepAnimationClass =
    stepDirection === 'forward'
      ? 'bb-menu-slide-right'
      : stepDirection === 'back'
        ? 'bb-menu-slide-left'
        : '';

  const menuOverlay = isOpen ? (
    <div
      aria-hidden={isClosing || undefined}
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 ${
        isClosing
          ? 'pointer-events-none bb-menu-backdrop-out'
          : 'bb-menu-backdrop-in'
      }`}
      style={{
        backgroundColor: 'rgba(6, 10, 18, 0.5)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        touchAction: 'none',
        overscrollBehavior: 'none',
      }}
      onClick={closeMenu}
    >
      <div
        role={isClosing ? undefined : 'dialog'}
        aria-modal={isClosing ? undefined : true}
        aria-label={isClosing ? undefined : activeGroup ? activeGroup.baseName : ariaLabel}
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[76dvh] w-full max-w-sm flex-col overflow-hidden rounded-3xl ${
          isClosing ? 'bb-menu-sheet-out' : 'bb-menu-sheet-in'
        }`}
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1.5px solid var(--accent-border)',
          boxShadow:
            '0 24px 56px -12px rgba(0, 0, 0, 0.45), var(--accent-glow)',
          touchAction: 'none',
        }}
      >
        {activeGroup ? (
          <div key={`group-${activeGroup.key}`} className={`flex min-h-0 flex-1 flex-col ${stepAnimationClass}`}>
            <div
              className="flex items-center justify-between gap-2 px-3.5 py-3"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderBottom: '1px solid var(--accent-border)',
              }}
            >
              <button
                type="button"
                onClick={handleBackToRoot}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-bold transition-transform duration-150 active:scale-90"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--accent-text)',
                  border: '1px solid var(--accent-border)',
                }}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Takaisin</span>
              </button>
              <span
                className="truncate text-sm font-extrabold tracking-tight"
                style={{ color: 'var(--accent-text)' }}
              >
                {activeGroup.baseName}
              </span>
              <button
                type="button"
                aria-label="Sulje"
                onClick={closeMenu}
                className="flex h-7 w-7 items-center justify-center rounded-full transition-transform duration-150 active:scale-90"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--accent-text)',
                  border: '1px solid var(--accent-border)',
                }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div
              role={isClosing ? undefined : 'listbox'}
              aria-label={isClosing ? undefined : `${activeGroup.baseName} vaihtoehdot`}
              className="bb-menu-scroll min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2.5"
            >
              {activeGroup.variants.map((variant) => {
                const isSelected =
                  justSelectedId !== null
                    ? variant.exercise.id === justSelectedId
                    : variant.exercise.id === selectedExercise?.id;
                return (
                  <button
                    key={variant.exercise.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleChooseExercise(variant.exercise.id)}
                    className="flex w-full items-center gap-3 rounded-2xl px-3.5 py-3.5 text-left text-[15px] font-semibold transition-all duration-150 active:scale-[0.96]"
                    style={
                      isSelected
                        ? {
                            backgroundColor: 'var(--accent-soft)',
                            color: 'var(--accent-text)',
                            border: '1.5px solid var(--accent-border)',
                          }
                        : {
                            backgroundColor: 'var(--bg-elevated)',
                            color: 'var(--text-primary)',
                            border: '1.5px solid transparent',
                          }
                    }
                  >
                    <span
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                      style={
                        isSelected
                          ? {
                              backgroundColor: 'var(--accent)',
                              color: 'var(--accent-on-fill)',
                            }
                          : {
                              border: '1.5px solid var(--border-subtle)',
                            }
                      }
                    >
                      {isSelected && (
                        <Check className="bb-menu-check-pop h-3.5 w-3.5 stroke-[3]" />
                      )}
                    </span>
                    <span className="flex-1 truncate">{variant.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div key="root-list" className={`flex min-h-0 flex-1 flex-col ${stepAnimationClass}`}>
            <div
              className="flex items-center justify-between gap-2 px-4 py-3"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderBottom: '1px solid var(--accent-border)',
              }}
            >
              <span
                className="text-xs font-extrabold uppercase tracking-wider"
                style={{ color: 'var(--accent-text)' }}
              >
                Valitse liike
              </span>
              <button
                type="button"
                aria-label="Sulje"
                onClick={closeMenu}
                className="flex h-7 w-7 items-center justify-center rounded-full transition-transform duration-150 active:scale-90"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--accent-text)',
                  border: '1px solid var(--accent-border)',
                }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div
              ref={rootListScrollRef}
              role={isClosing ? undefined : 'listbox'}
              aria-label={isClosing ? undefined : ariaLabel}
              className="bb-menu-scroll min-h-0 flex-1 space-y-1 overflow-y-auto p-2.5"
            >
              {entries.map((entry) => {
                if (entry.kind === 'single') {
                  const isSelected =
                    justSelectedId !== null
                      ? entry.exercise.id === justSelectedId
                      : entry.exercise.id === selectedExercise?.id;
                  return (
                    <button
                      key={entry.exercise.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => handleChooseExercise(entry.exercise.id)}
                      className="flex w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-left text-[15px] font-semibold transition-all duration-150 active:scale-[0.96]"
                      style={
                        isSelected
                          ? {
                              backgroundColor: 'var(--accent-soft)',
                              color: 'var(--accent-text)',
                              border: '1.5px solid var(--accent-border)',
                            }
                          : {
                              backgroundColor: 'transparent',
                              color: 'var(--text-primary)',
                              border: '1.5px solid transparent',
                            }
                      }
                    >
                      <span
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                        style={
                          isSelected
                            ? {
                                backgroundColor: 'var(--accent)',
                                color: 'var(--accent-on-fill)',
                              }
                            : undefined
                        }
                      >
                        {isSelected && (
                          <Check className="bb-menu-check-pop h-3.5 w-3.5 stroke-[3]" />
                        )}
                      </span>
                      <span className="flex-1 truncate">{entry.baseName}</span>
                    </button>
                  );
                }

                const activeVariant = entry.variants.find(
                  (v) => v.exercise.id === (justSelectedId ?? selectedExercise?.id),
                );
                const isGroupSelected = Boolean(activeVariant);

                return (
                  <button
                    key={entry.key}
                    type="button"
                    role="option"
                    aria-selected={isGroupSelected}
                    aria-haspopup="listbox"
                    onClick={() => handleOpenGroup(entry.key)}
                    className="group flex w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-left text-[15px] font-semibold transition-all duration-150 active:scale-[0.96]"
                    style={
                      isGroupSelected
                        ? {
                            backgroundColor: 'var(--accent-soft)',
                            color: 'var(--accent-text)',
                            border: '1.5px solid var(--accent-border)',
                          }
                        : {
                            backgroundColor: 'transparent',
                            color: 'var(--text-primary)',
                            border: '1.5px solid transparent',
                          }
                    }
                  >
                    <span
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                      style={
                        isGroupSelected
                          ? {
                              backgroundColor: 'var(--accent)',
                              color: 'var(--accent-on-fill)',
                            }
                          : undefined
                      }
                    >
                      {isGroupSelected && (
                        <Check className="bb-menu-check-pop h-3.5 w-3.5 stroke-[3]" />
                      )}
                    </span>
                    <span className="flex-1 truncate">{entry.baseName}</span>
                    {activeVariant ? (
                      <span
                        aria-hidden="true"
                        className="rounded-full px-2 py-0.5 text-[11px] font-bold"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          color: 'var(--accent-text)',
                          border: '1px solid var(--accent-border)',
                        }}
                      >
                        {activeVariant.label}
                      </span>
                    ) : (
                      <span
                        aria-hidden="true"
                        className="rounded-full px-2 py-0.5 text-[11px] font-bold"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          color: 'var(--text-muted)',
                        }}
                      >
                        {entry.variants.length}
                      </span>
                    )}
                    <span
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-transform duration-150 group-active:translate-x-0.5"
                      style={{
                        backgroundColor: isGroupSelected
                          ? 'var(--bg-surface)'
                          : 'var(--bg-elevated)',
                        color: isGroupSelected ? 'var(--accent-text)' : 'var(--text-muted)',
                      }}
                      aria-hidden="true"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  ) : null;

  return (
    <>
      <button
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={isMenuInteractive}
        disabled={isDisabled}
        data-selected-exercise-id={selectedExercise?.id ?? ''}
        onClick={openMenu}
        className={`bb-input flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm font-bold transition-transform duration-150 active:scale-[0.97] disabled:opacity-60 ${
          triggerPulseKey > 0 ? 'bb-trigger-selected' : ''
        }`}
      >
        <span className="truncate">{selectedExercise?.name ?? emptyLabel}</span>
        <ChevronsUpDown
          className="h-4 w-4 shrink-0"
          style={{ color: 'var(--text-muted)' }}
          aria-hidden="true"
        />
      </button>

      {menuOverlay && createPortal(menuOverlay, document.body)}
    </>
  );
}

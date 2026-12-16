import { useEffect, useMemo, useState } from 'react';
import { Award, ChevronDown, ChevronUp, Info, TrendingUp, User, Users } from 'lucide-react';
import { useApp, type ProgressViewMode } from '../context/AppContext';
import {
  findDefaultExerciseForGroup,
  getExerciseGroupLabel,
  isBenchPressExercise,
  isBodyweightModeCategory,
  sortExercisesAlphabetically,
} from '../lib/finnish';
import {
  computeProgressionByLifter,
  formatWeightNumber,
  parseLocalDateMs,
  type ProgressionPoint,
  type ProgressTimeRange,
  type WeightedProgressMetric,
} from '../lib/metrics';
import type { Exercise, ExerciseGroup, PullupMode } from '../types/models';
import { ExerciseGroupPicker } from './ExerciseGroupPicker';
import { GroupedExerciseSelector } from './GroupedExerciseSelector';
import { LifterAvatar } from './LifterAvatar';
import { LifterInsightsView } from './LifterInsightsView';

const TIME_RANGE_OPTIONS: readonly { id: ProgressTimeRange; label: string }[] = [
  { id: '1m', label: '1 kk' },
  { id: '3m', label: '3 kk' },
  { id: 'all', label: 'Kaikki' },
];

interface SelectedChartPoint {
  lifterId: string;
  lifterName: string;
  avatarColor: string;
  point: ProgressionPoint;
}

function formatAxisDateLabel(ms: number): string {
  const d = new Date(ms);
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${month}-${day}`;
}

export function ProgressTab() {
  const { snapshot, mainUser, progressDraft, setProgressDraft } = useApp();

  const {
    viewMode,
    selectedInsightLifterId,
    selectedBodyGroup,
    selectedExerciseId,
    pullupMode,
    weightedMetric,
    timeRange,
    visibleLifterIds,
    hasInitializedGroup,
  } = progressDraft;

  const [showOneRmInfo, setShowOneRmInfo] = useState<boolean>(false);
  const [selectedPoint, setSelectedPoint] = useState<SelectedChartPoint | null>(null);

  const setViewMode = (next: ProgressViewMode) =>
    setProgressDraft((prev) => ({ ...prev, viewMode: next }));
  const setSelectedInsightLifterId = (next: string) =>
    setProgressDraft((prev) => ({ ...prev, selectedInsightLifterId: next }));
  const setSelectedExerciseId = (next: string) =>
    setProgressDraft((prev) => ({ ...prev, selectedExerciseId: next }));
  const setPullupMode = (next: PullupMode) =>
    setProgressDraft((prev) => ({ ...prev, pullupMode: next }));
  const setWeightedMetric = (next: WeightedProgressMetric) =>
    setProgressDraft((prev) => ({ ...prev, weightedMetric: next }));
  const setTimeRange = (next: ProgressTimeRange) =>
    setProgressDraft((prev) => ({ ...prev, timeRange: next }));

  const sortedExercises = useMemo(
    () => sortExercisesAlphabetically(snapshot.exercises),
    [snapshot.exercises],
  );

  useEffect(() => {
    if (sortedExercises.length === 0 || hasInitializedGroup) return;
    const bench = sortedExercises.find((e) => isBenchPressExercise(e)) ?? sortedExercises[0];
    setProgressDraft((prev) => ({
      ...prev,
      selectedBodyGroup: bench.bodyGroup,
      selectedExerciseId: bench.id,
      hasInitializedGroup: true,
    }));
  }, [sortedExercises, hasInitializedGroup, setProgressDraft]);

  useEffect(() => {
    if (snapshot.lifters.length === 0) return;
    setProgressDraft((prev) => {
      if (
        prev.selectedInsightLifterId &&
        snapshot.lifters.some((l) => l.id === prev.selectedInsightLifterId)
      ) {
        return prev;
      }
      return {
        ...prev,
        selectedInsightLifterId: mainUser?.id ?? snapshot.lifters[0].id,
      };
    });
  }, [snapshot.lifters, mainUser, setProgressDraft]);

  const exercisesInSelectedGroup = useMemo(
    () => sortedExercises.filter((e) => e.bodyGroup === selectedBodyGroup),
    [sortedExercises, selectedBodyGroup],
  );

  useEffect(() => {
    if (!hasInitializedGroup) return;
    if (exercisesInSelectedGroup.length === 0) {
      if (selectedExerciseId !== '') {
        setProgressDraft((prev) => ({ ...prev, selectedExerciseId: '' }));
      }
      return;
    }
    if (!exercisesInSelectedGroup.some((e) => e.id === selectedExerciseId)) {
      const fallback = findDefaultExerciseForGroup(exercisesInSelectedGroup, selectedBodyGroup);
      setProgressDraft((prev) => ({
        ...prev,
        selectedExerciseId: fallback?.id ?? '',
      }));
    }
  }, [
    exercisesInSelectedGroup,
    selectedExerciseId,
    selectedBodyGroup,
    hasInitializedGroup,
    setProgressDraft,
  ]);

  useEffect(() => {
    setProgressDraft((prev) => {
      const validIds = snapshot.lifters.map((l) => l.id);
      if (prev.visibleLifterIds.length === 0) {
        return { ...prev, visibleLifterIds: validIds };
      }
      const kept = prev.visibleLifterIds.filter((id) => validIds.includes(id));
      const nextIds = kept.length > 0 ? kept : validIds;
      if (
        nextIds.length === prev.visibleLifterIds.length &&
        nextIds.every((id, idx) => id === prev.visibleLifterIds[idx])
      ) {
        return prev;
      }
      return { ...prev, visibleLifterIds: nextIds };
    });
  }, [snapshot.lifters, setProgressDraft]);

  // Clear tapped tooltip when chart filters change
  useEffect(() => {
    setSelectedPoint(null);
  }, [selectedExerciseId, pullupMode, weightedMetric, timeRange, visibleLifterIds]);

  const selectedExercise = useMemo(
    () =>
      exercisesInSelectedGroup.find((e) => e.id === selectedExerciseId) ??
      exercisesInSelectedGroup[0],
    [exercisesInSelectedGroup, selectedExerciseId],
  );

  const handleSelectBodyGroup = (group: ExerciseGroup) => {
    const groupExercises = sortedExercises.filter((e) => e.bodyGroup === group);
    const defaultEx = findDefaultExerciseForGroup(groupExercises, group);
    setProgressDraft((prev) => ({
      ...prev,
      hasInitializedGroup: true,
      selectedBodyGroup: group,
      selectedExerciseId: defaultEx?.id ?? '',
    }));
  };

  const toggleLifterVisibility = (lifterId: string) => {
    setProgressDraft((prev) => {
      const current = prev.visibleLifterIds;
      if (current.includes(lifterId)) {
        if (current.length === 1) return prev;
        return { ...prev, visibleLifterIds: current.filter((id) => id !== lifterId) };
      }
      return { ...prev, visibleLifterIds: [...current, lifterId] };
    });
  };

  const handleInspectExerciseFromInsights = (
    exercise: Exercise,
    lifterId: string,
    mode?: PullupMode,
  ) => {
    const useE1rm = !isBodyweightModeCategory(exercise.category) || mode === 'weighted';
    setProgressDraft((prev) => ({
      ...prev,
      hasInitializedGroup: true,
      selectedBodyGroup: exercise.bodyGroup,
      selectedExerciseId: exercise.id,
      pullupMode: isBodyweightModeCategory(exercise.category) && mode ? mode : prev.pullupMode,
      weightedMetric: useE1rm ? 'e1rm' : prev.weightedMetric,
      visibleLifterIds: prev.visibleLifterIds.includes(lifterId)
        ? prev.visibleLifterIds
        : [...prev.visibleLifterIds, lifterId],
      viewMode: 'crew',
    }));
  };

  const progression = useMemo(() => {
    if (!selectedExercise) return null;
    return computeProgressionByLifter({
      sessions: snapshot.sessions,
      sets: snapshot.sets,
      exercise: selectedExercise,
      lifterIds: snapshot.lifters.map((l) => l.id),
      pullupMode,
      weightedMetric,
      timeRange,
    });
  }, [
    snapshot.sessions,
    snapshot.sets,
    snapshot.lifters,
    selectedExercise,
    pullupMode,
    weightedMetric,
    timeRange,
  ]);

  if (sortedExercises.length === 0) {
    return null;
  }

  const allDates = progression
    ? Array.from(
        new Set(
          visibleLifterIds.flatMap((id) =>
            (progression.seriesByLifter[id] ?? []).map((pt) => pt.sessionDate),
          ),
        ),
      ).sort((a, b) => a.localeCompare(b))
    : [];

  const allValues = progression
    ? visibleLifterIds.flatMap((id) => (progression.seriesByLifter[id] ?? []).map((pt) => pt.value))
    : [];

  const hasChartData = allValues.length > 0;
  const minVal = hasChartData ? Math.min(...allValues) : 0;
  const maxVal = hasChartData ? Math.max(...allValues) : 100;
  const yMin = Math.max(0, Math.floor(minVal * 0.85));
  const yMax = maxVal === yMin ? yMin + 10 : Math.ceil(maxVal * 1.1);

  const chartWidth = 340;
  const chartHeight = 185;
  const padLeft = 44;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 30;
  const plotW = chartWidth - padLeft - padRight;
  const plotH = chartHeight - padTop - padBottom;

  // True calendar time-scaled X-axis
  const dateTimestamps = allDates.map(parseLocalDateMs);
  const minTimeMs = dateTimestamps.length > 0 ? Math.min(...dateTimestamps) : 0;
  const maxTimeMs = dateTimestamps.length > 0 ? Math.max(...dateTimestamps) : 0;
  const timeSpanMs = maxTimeMs - minTimeMs;

  const xForDate = (dateStr: string): number => {
    if (allDates.length <= 1 || timeSpanMs <= 0) return padLeft + plotW / 2;
    const t = parseLocalDateMs(dateStr);
    return padLeft + ((t - minTimeMs) / timeSpanMs) * plotW;
  };

  const yForValue = (v: number): number => {
    const ratio = (v - yMin) / Math.max(1, yMax - yMin);
    return padTop + plotH - ratio * plotH;
  };

  const showWeightedMetricToggle = Boolean(
    selectedExercise &&
    (!isBodyweightModeCategory(selectedExercise.category) || pullupMode === 'weighted'),
  );

  // Build X-axis tick labels (start, optional midpoint when span >= 4 days, end)
  const xAxisTicks: { x: number; label: string; anchor: 'start' | 'middle' | 'end' }[] = [];
  if (allDates.length === 1) {
    xAxisTicks.push({
      x: padLeft + plotW / 2,
      label: allDates[0].slice(5),
      anchor: 'middle',
    });
  } else if (allDates.length > 1) {
    xAxisTicks.push({
      x: padLeft,
      label: allDates[0].slice(5),
      anchor: 'start',
    });
    const fourDaysMs = 4 * 24 * 60 * 60 * 1000;
    if (timeSpanMs >= fourDaysMs) {
      const midMs = minTimeMs + timeSpanMs / 2;
      xAxisTicks.push({
        x: padLeft + plotW / 2,
        label: formatAxisDateLabel(midMs),
        anchor: 'middle',
      });
    }
    xAxisTicks.push({
      x: padLeft + plotW,
      label: allDates[allDates.length - 1].slice(5),
      anchor: 'end',
    });
  }

  return (
    <div className="space-y-4">
      <h2 className="pt-2 text-display font-bold">Kehitys</h2>
      {/* Top Mode Switcher: Crew vs Single Lifter */}
      <div className="bb-segments" role="group" aria-label="Kehityksen näkymä">
        <button
          type="button"
          aria-pressed={viewMode === 'crew'}
          onClick={() => setViewMode('crew')}
          className="flex items-center justify-center gap-2"
        >
          <Users className="size-4" aria-hidden="true" />
          Porukka
        </button>
        <button
          type="button"
          aria-pressed={viewMode === 'lifter'}
          onClick={() => setViewMode('lifter')}
          className="flex items-center justify-center gap-2"
        >
          <User className="size-4" aria-hidden="true" />
          Oma näkymä
        </button>
      </div>

      {viewMode === 'lifter' ? (
        <LifterInsightsView
          lifters={snapshot.lifters}
          selectedLifterId={selectedInsightLifterId}
          onSelectLifter={setSelectedInsightLifterId}
          sessions={snapshot.sessions}
          sets={snapshot.sets}
          exercises={snapshot.exercises}
          onInspectExercise={handleInspectExerciseFromInsights}
        />
      ) : (
        <>
          <section className="space-y-3" aria-label="Kehityksen suodattimet">
            <div className="space-y-2">
              <ExerciseGroupPicker
                ariaLabel="Kehityksen liikeryhmä"
                value={selectedBodyGroup}
                onSelect={handleSelectBodyGroup}
              />
              <GroupedExerciseSelector
                id="progress-exercise-select"
                ariaLabel="Kehityksen liike"
                exercises={exercisesInSelectedGroup}
                selectedExerciseId={selectedExercise?.id ?? ''}
                onSelect={setSelectedExerciseId}
              />
            </div>

            {selectedExercise && isBodyweightModeCategory(selectedExercise.category) && (
              <div className="bb-segments" role="group" aria-label="Leuanvedon seurantatapa">
                {(
                  [
                    { id: 'assisted', label: 'Kuminauha' },
                    { id: 'bodyweight', label: 'Kehonpaino' },
                    { id: 'weighted', label: '+ Kilot' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={pullupMode === opt.id}
                    onClick={() => setPullupMode(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {showWeightedMetricToggle && progression && (
              <div className="space-y-2">
                <div className="bb-segments" role="group" aria-label="Kehitysmittari">
                  <button
                    type="button"
                    aria-pressed={weightedMetric === 'topWeight'}
                    onClick={() => {
                      setWeightedMetric('topWeight');
                      setShowOneRmInfo(false);
                    }}
                  >
                    Maksimipaino ({progression.yAxisUnit})
                  </button>
                  <button
                    type="button"
                    aria-pressed={weightedMetric === 'e1rm'}
                    onClick={() => setWeightedMetric('e1rm')}
                  >
                    Arvioitu 1RM ({progression.yAxisUnit})
                  </button>
                </div>

                {weightedMetric === 'e1rm' && (
                  <div data-testid="e1rm-info-dropdown" className="px-1">
                    <button
                      type="button"
                      aria-expanded={showOneRmInfo}
                      onClick={() => setShowOneRmInfo((prev) => !prev)}
                      className="flex w-full items-center justify-between gap-2 text-left text-xs font-bold transition hover:opacity-95"
                      style={{ color: 'var(--accent-text)' }}
                    >
                      <span className="flex items-center gap-2">
                        <Info className="h-3.5 w-3.5 shrink-0" />
                        <span>Miten Arvioitu 1RM lasketaan?</span>
                      </span>
                      {showOneRmInfo ? (
                        <ChevronUp className="h-4 w-4 shrink-0" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0" />
                      )}
                    </button>

                    {showOneRmInfo && (
                      <div
                        className="space-y-2 border-t pt-2 text-sm leading-relaxed"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <p>
                          Arvioitu yhden toiston maksimi (<strong>1RM</strong>) lasketaan{' '}
                          <strong>Epleyn kaavalla</strong>:
                        </p>
                        <p
                          className="rounded-lg px-3 py-2 text-sm font-bold tabular-nums"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--accent-text)',
                          }}
                        >
                          Arvioitu 1RM = paino × (1 + toistot / 30)
                        </p>
                        <p style={{ color: 'var(--text-muted)' }}>
                          Esimerkki: 80 kg × 8 toistoa → 80 × (1 + 8 / 30) ≈ 101,3 kg. Käyrä pysyy
                          aiemmassa ennätystasossa, kunnes uusi parempi 1RM saavutetaan.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Time Range Filter */}
            <div
              className="grid grid-cols-3 border-b border-subtle"
              role="group"
              aria-label="Aikaväli"
            >
              {TIME_RANGE_OPTIONS.map((opt) => {
                const active = timeRange === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTimeRange(opt.id)}
                    className={`border-b-2 text-sm transition-colors ${
                      active
                        ? 'border-highlight font-bold text-highlight'
                        : 'border-transparent text-muted'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* Lifter Toggles */}
            <div className="flex flex-wrap gap-1" role="group" aria-label="Vertaile treenaajia">
              {snapshot.lifters.map((lifter) => {
                const active = visibleLifterIds.includes(lifter.id);
                return (
                  <button
                    key={lifter.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleLifterVisibility(lifter.id)}
                    className={`inline-flex flex-auto items-center justify-center gap-2 rounded-xl border px-2 text-xs transition-colors ${
                      active
                        ? 'border-transparent bg-elevated font-bold'
                        : 'border-subtle text-muted'
                    }`}
                  >
                    <span
                      className="size-2 shrink-0 rounded-full border-2"
                      style={{
                        backgroundColor: active ? lifter.avatarColor : 'transparent',
                        borderColor: lifter.avatarColor,
                      }}
                    />
                    {lifter.name}
                  </button>
                );
              })}
            </div>
          </section>

          {!selectedExercise || !progression ? (
            <section className="bb-widget flex flex-col items-center p-8 text-center">
              <TrendingUp className="mb-2 h-6 w-6" style={{ color: 'var(--text-muted)' }} />
              <p className="text-sm font-bold">
                Ei vielä liikkeitä ryhmässä {getExerciseGroupLabel(selectedBodyGroup)}
              </p>
              <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                Lisää uusi liike Treeni- tai Asetukset-välilehdellä nähdäksesi kehityskäyrät.
              </p>
            </section>
          ) : (
            <>
              {/* SVG Progression Chart */}
              <section className="bb-widget p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="h-4 w-4" style={{ color: 'var(--accent-text)' }} />
                    <h3 className="text-base font-bold">Kehitys treeneittäin</h3>
                  </div>
                  <span className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                    {progression.yAxisUnit}
                  </span>
                </div>

                {!hasChartData ? (
                  <div className="flex flex-col items-center px-3 py-6 text-center">
                    <TrendingUp className="mb-2 h-6 w-6" style={{ color: 'var(--text-muted)' }} />
                    <p className="text-sm font-bold">
                      {timeRange === 'all'
                        ? `Ei vielä sarjoja liikkeelle ${selectedExercise.name}`
                        : `Ei sarjoja valitulla aikavälillä (${selectedExercise.name})`}
                    </p>
                    <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                      {timeRange === 'all'
                        ? 'Kirjaa sarjoja Treeni-välilehdellä nähdäksesi kehityskäyrät.'
                        : 'Kokeile pidempää aikaväliä nähdäksesi aiemmat treenit.'}
                    </p>
                  </div>
                ) : (
                  <div>
                    <svg
                      viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                      className="w-full overflow-visible"
                      role="img"
                      aria-label={`Liikkeen ${selectedExercise.name} kehityskaavio`}
                    >
                      {[0, 0.5, 1].map((t) => {
                        const val = Math.round((yMin + (yMax - yMin) * t) * 10) / 10;
                        const y = yForValue(val);
                        return (
                          <g key={t}>
                            <line
                              x1={padLeft}
                              x2={chartWidth - padRight}
                              y1={y}
                              y2={y}
                              stroke="var(--border-subtle)"
                              strokeDasharray="3 3"
                            />
                            <text
                              x={padLeft - 6}
                              y={y + 3.5}
                              textAnchor="end"
                              fontSize="12"
                              fill="var(--text-muted)"
                            >
                              {formatWeightNumber(val)}
                            </text>
                          </g>
                        );
                      })}

                      {/* Time-scaled X-axis date labels */}
                      {xAxisTicks.map((tick, idx) => (
                        <text
                          key={`${tick.label}-${idx}`}
                          x={tick.x}
                          y={chartHeight - 6}
                          textAnchor={tick.anchor}
                          fontSize="12"
                          fill="var(--text-muted)"
                        >
                          {tick.label}
                        </text>
                      ))}

                      {/* Lifter Lines & Points */}
                      {snapshot.lifters
                        .filter((l) => visibleLifterIds.includes(l.id))
                        .map((lifter) => {
                          const pts = progression.seriesByLifter[lifter.id] ?? [];
                          if (pts.length === 0) return null;

                          const polylinePoints = pts
                            .map((pt) => `${xForDate(pt.sessionDate)},${yForValue(pt.value)}`)
                            .join(' ');

                          return (
                            <g key={lifter.id}>
                              {pts.length > 1 && (
                                <polyline
                                  fill="none"
                                  stroke={lifter.avatarColor}
                                  strokeWidth="2.5"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  points={polylinePoints}
                                />
                              )}
                              {pts.map((pt) => {
                                const cx = xForDate(pt.sessionDate);
                                const cy = yForValue(pt.value);
                                const isPointSelected =
                                  selectedPoint?.lifterId === lifter.id &&
                                  selectedPoint?.point.sessionDate === pt.sessionDate;
                                const togglePoint = () => {
                                  setSelectedPoint((prev) =>
                                    prev?.lifterId === lifter.id &&
                                    prev.point.sessionDate === pt.sessionDate
                                      ? null
                                      : {
                                          lifterId: lifter.id,
                                          lifterName: lifter.name,
                                          avatarColor: lifter.avatarColor,
                                          point: pt,
                                        },
                                  );
                                };
                                return (
                                  <g
                                    key={`${lifter.id}-${pt.sessionDate}`}
                                    className="cursor-pointer"
                                    role="button"
                                    tabIndex={0}
                                    aria-pressed={isPointSelected}
                                    aria-label={`${lifter.name} ${pt.sessionDate}: ${formatWeightNumber(pt.value)} ${progression.yAxisUnit}`}
                                    onClick={togglePoint}
                                    onKeyDown={(event) => {
                                      if (event.key === 'Enter' || event.key === ' ') {
                                        event.preventDefault();
                                        togglePoint();
                                      }
                                    }}
                                  >
                                    {isPointSelected && (
                                      <circle
                                        cx={cx}
                                        cy={cy}
                                        r="7.5"
                                        fill="none"
                                        stroke={lifter.avatarColor}
                                        strokeWidth="2"
                                        opacity="0.7"
                                      />
                                    )}
                                    <circle
                                      cx={cx}
                                      cy={cy}
                                      r={isPointSelected ? '5' : '4'}
                                      fill={lifter.avatarColor}
                                      stroke="var(--bg-surface)"
                                      strokeWidth="1.5"
                                    >
                                      <title>
                                        {lifter.name} ({pt.sessionDate}):{' '}
                                        {formatWeightNumber(pt.value)} {progression.yAxisUnit} (
                                        {pt.detailLabel})
                                      </title>
                                    </circle>
                                    {/* Larger invisible touch target for mobile taps */}
                                    <circle cx={cx} cy={cy} r="16" fill="transparent" />
                                  </g>
                                );
                              })}
                            </g>
                          );
                        })}
                    </svg>

                    {/* Interactive Tap Tooltip Banner */}
                    {selectedPoint ? (
                      <div
                        data-testid="chart-point-tooltip"
                        className="bb-subcard mt-3 flex flex-wrap items-start justify-between gap-2 p-3 text-xs tabular-nums"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 font-bold">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: selectedPoint.avatarColor }}
                            />
                            <span>{selectedPoint.lifterName}</span>
                            <span style={{ color: 'var(--text-muted)' }}>
                              · {selectedPoint.point.sessionDate}
                            </span>
                          </div>
                          {selectedPoint.point.carriedFromDate ? (
                            <div
                              className="mt-1 text-xs"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              Ylläpidetty ennätys ({selectedPoint.point.carriedFromDate}) · Treenin
                              paras: {selectedPoint.point.detailLabel}
                              {selectedPoint.point.rawValue !== undefined
                                ? ` (${formatWeightNumber(selectedPoint.point.rawValue)} ${progression.yAxisUnit})`
                                : ''}
                            </div>
                          ) : (
                            <div
                              className="mt-1 text-xs"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              Paras sarja: {selectedPoint.point.detailLabel}
                            </div>
                          )}
                        </div>
                        <div className="shrink-0 text-base font-bold text-highlight">
                          {formatWeightNumber(selectedPoint.point.value)} {progression.yAxisUnit}
                        </div>
                      </div>
                    ) : (
                      <p className="mt-2 text-center text-xs text-muted">
                        Napauta pistettä nähdäksesi treenin tiedot
                      </p>
                    )}
                  </div>
                )}
              </section>

              {/* Personal Records Grid */}
              <section className="bb-widget p-4">
                <div className="mb-3 flex items-center gap-2">
                  <Award className="h-4 w-4" style={{ color: 'var(--accent-text)' }} />
                  <h3 className="text-base font-bold">
                    {showWeightedMetricToggle && weightedMetric === 'e1rm'
                      ? 'Porukan arvioidut ykkösmaksimit'
                      : 'Porukan omat ennätykset'}
                  </h3>
                </div>

                <div className="divide-y divide-subtle">
                  {snapshot.lifters.map((lifter) => {
                    const pr = progression.prsByLifter[lifter.id];
                    return (
                      <div key={lifter.id} className="py-3 tabular-nums">
                        <div className="flex items-center gap-2">
                          <LifterAvatar lifter={lifter} />
                          <span className="min-w-0 flex-1 text-sm font-bold">{lifter.name}</span>
                          {pr && (
                            <span className="text-display font-bold text-highlight">
                              {formatWeightNumber(pr.bestValue)} {pr.unit}
                            </span>
                          )}
                        </div>

                        {pr ? (
                          <div className="mt-1 pl-10">
                            <div className="text-sm text-secondary">
                              Paras sarja: {pr.bestSetLabel}
                            </div>
                            <div className="mt-1 text-xs text-muted">
                              {pr.sessionDate} · {pr.totalSets}{' '}
                              {pr.totalSets === 1 ? 'sarja yhteensä' : 'sarjaa yhteensä'}
                            </div>
                          </div>
                        ) : (
                          <p className="mt-1 pl-10 text-xs text-muted">
                            Ei vielä kirjattuja sarjoja
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}

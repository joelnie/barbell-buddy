import { useMemo, useState } from 'react';
import { Activity, BarChart3, Flame, TrendingUp } from 'lucide-react';
import { getExerciseGroupLabel } from '../lib/finnish';
import {
  computeLifterInsights,
  formatWeightNumber,
  parseLocalDateMs,
  type HeatmapDay,
  type WeeklyBodyGroupSets,
} from '../lib/metrics';
import type { Exercise, Lifter, PullupMode, WorkoutSession, WorkoutSet } from '../types/models';

const BODY_GROUP_COLORS = {
  upper: '#38bdf8',
  lower: '#f97316',
  core: '#a855f7',
} as const;

const WEEKDAY_LABELS = ['Ma', '', 'Ke', '', 'Pe', '', 'Su'] as const;

const FINNISH_MONTH_ABBR = [
  'tammi',
  'helmi',
  'maalis',
  'huhti',
  'touko',
  'kesä',
  'heinä',
  'elo',
  'syys',
  'loka',
  'marras',
  'joulu',
] as const;

interface LifterInsightsViewProps {
  lifters: Lifter[];
  selectedLifterId: string;
  onSelectLifter: (lifterId: string) => void;
  sessions: WorkoutSession[];
  sets: WorkoutSet[];
  exercises: Exercise[];
  onInspectExercise: (exercise: Exercise, lifterId: string, pullupMode?: PullupMode) => void;
}

function getHeatmapCellOpacity(intensity: HeatmapDay['intensity']): number {
  switch (intensity) {
    case 0:
      return 0;
    case 1:
      return 0.28;
    case 2:
      return 0.52;
    case 3:
      return 0.78;
    case 4:
      return 1;
  }
}

export function LifterInsightsView({
  lifters,
  selectedLifterId,
  onSelectLifter,
  sessions,
  sets,
  exercises,
  onInspectExercise,
}: LifterInsightsViewProps) {
  const [selectedDay, setSelectedDay] = useState<HeatmapDay | null>(null);
  const [selectedWeek, setSelectedWeek] = useState<WeeklyBodyGroupSets | null>(null);

  const selectedLifter = useMemo(
    () => lifters.find((l) => l.id === selectedLifterId) ?? lifters[0],
    [lifters, selectedLifterId],
  );

  const insights = useMemo(() => {
    if (!selectedLifter) return null;
    return computeLifterInsights({
      sessions,
      sets,
      exercises,
      lifterId: selectedLifter.id,
      heatmapWeekCount: 12,
      weeklyBarWeekCount: 8,
    });
  }, [sessions, sets, exercises, selectedLifter]);

  if (!selectedLifter || !insights) {
    return null;
  }

  const accentColor = selectedLifter.avatarColor || 'var(--accent)';

  // Compute month labels for the heatmap columns
  const monthLabels: { col: number; label: string }[] = [];
  let lastMonth = -1;
  insights.heatmapWeeks.forEach((week, colIdx) => {
    const firstNonFuture = week.find((d) => !d.isFuture) ?? week[0];
    if (!firstNonFuture) return;
    const monthIdx = Number(firstNonFuture.date.slice(5, 7)) - 1;
    if (monthIdx !== lastMonth && monthIdx >= 0 && monthIdx < 12) {
      // Avoid cramming two labels right next to each other
      if (monthLabels.length === 0 || colIdx - monthLabels[monthLabels.length - 1].col >= 2) {
        monthLabels.push({ col: colIdx, label: FINNISH_MONTH_ABBR[monthIdx] });
      }
      lastMonth = monthIdx;
    }
  });

  // Stacked bar chart geometry
  const barChartW = 340;
  const barChartH = 155;
  const bPadLeft = 28;
  const bPadRight = 8;
  const bPadTop = 14;
  const bPadBottom = 26;
  const bPlotW = barChartW - bPadLeft - bPadRight;
  const bPlotH = barChartH - bPadTop - bPadBottom;
  const maxWeekTotal = Math.max(
    4,
    ...insights.weeklyBodyGroupSets.map((w) => w.total),
  );
  const yMaxBars = Math.ceil(maxWeekTotal / 5) * 5;
  const weekCount = Math.max(1, insights.weeklyBodyGroupSets.length);
  const slotW = bPlotW / weekCount;
  const barW = Math.min(24, slotW * 0.62);

  const totalBgSets = insights.bodyGroupTotals.total;
  const pct = (count: number) =>
    totalBgSets > 0 ? Math.round((count / totalBgSets) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Lifter Selector */}
      <section className="bb-widget space-y-3 p-4">
        <div
          className="text-xs font-bold uppercase tracking-wider"
          style={{ color: 'var(--text-muted)' }}
        >
          Valitse treenaaja
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Valitse treenaaja">
          {lifters.map((lifter) => {
            const active = lifter.id === selectedLifter.id;
            return (
              <button
                key={lifter.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  onSelectLifter(lifter.id);
                  setSelectedDay(null);
                  setSelectedWeek(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  active ? 'bb-pill-active' : 'bb-pill-idle opacity-75'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: lifter.avatarColor }}
                />
                {lifter.name}
              </button>
            );
          })}
        </div>

        {/* Quick KPI Row */}
        <div className="grid grid-cols-4 gap-2 pt-1">
          <div className="bb-subcard px-2 py-2.5 text-center">
            <div className="text-base font-extrabold" style={{ color: 'var(--accent-text)' }}>
              {insights.totalSessions}
            </div>
            <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
              Treenit
            </div>
          </div>
          <div className="bb-subcard px-2 py-2.5 text-center">
            <div className="text-base font-extrabold" style={{ color: 'var(--accent-text)' }}>
              {insights.sessionsLast30Days}
            </div>
            <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
              Viim. 30 pv
            </div>
          </div>
          <div className="bb-subcard px-2 py-2.5 text-center">
            <div className="flex items-center justify-center gap-0.5 text-base font-extrabold" style={{ color: 'var(--accent-text)' }}>
              {insights.currentWeekStreak > 0 && <Flame className="h-3.5 w-3.5" />}
              <span>{insights.currentWeekStreak}</span>
            </div>
            <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
              Putki (vk)
            </div>
          </div>
          <div className="bb-subcard px-2 py-2.5 text-center">
            <div className="text-base font-extrabold" style={{ color: 'var(--accent-text)' }}>
              {insights.totalSets}
            </div>
            <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
              Sarjat
            </div>
          </div>
        </div>
      </section>

      {/* Consistency Heatmap */}
      <section className="bb-widget p-4" data-testid="consistency-heatmap">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4" style={{ color: 'var(--accent-text)' }} />
            <h3 className="text-sm font-extrabold">Treeniaktiivisuus (12 vk)</h3>
          </div>
          <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            Napauta päivää
          </span>
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[290px]">
            {/* Month labels row */}
            <div className="mb-1 flex items-center pl-6">
              <div className="relative h-3.5 flex-1">
                {monthLabels.map((m) => (
                  <span
                    key={`${m.col}-${m.label}`}
                    className="absolute text-[9.5px] font-semibold capitalize"
                    style={{
                      left: `${(m.col / insights.heatmapWeeks.length) * 100}%`,
                      color: 'var(--text-muted)',
                    }}
                  >
                    {m.label}
                  </span>
                ))}
              </div>
            </div>

            {/* Heatmap Grid */}
            <div className="flex gap-1.5">
              {/* Weekday labels */}
              <div className="grid grid-rows-7 gap-1 pt-0.5 text-[9px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                {WEEKDAY_LABELS.map((lbl, idx) => (
                  <div key={idx} className="flex h-4 items-center justify-end pr-0.5 leading-none">
                    {lbl}
                  </div>
                ))}
              </div>

              {/* Week columns */}
              <div className="grid flex-1 grid-cols-12 gap-1">
                {insights.heatmapWeeks.map((week, wIdx) => (
                  <div key={wIdx} className="grid grid-rows-7 gap-1">
                    {week.map((day) => {
                      const isSelected = selectedDay?.date === day.date;
                      const opacity = getHeatmapCellOpacity(day.intensity);
                      return (
                        <button
                          key={day.date}
                          type="button"
                          disabled={day.isFuture}
                          aria-label={`${day.date}: ${day.setsCount} sarjaa`}
                          onClick={() =>
                            setSelectedDay((prev) => (prev?.date === day.date ? null : day))
                          }
                          className="relative h-4 w-full rounded-[4px] transition disabled:opacity-25"
                          style={{
                            backgroundColor: 'var(--bg-input)',
                            border: isSelected
                              ? '1.5px solid var(--text-primary)'
                              : '1px solid var(--border-subtle)',
                          }}
                        >
                          {opacity > 0 && (
                            <span
                              className="pointer-events-none absolute inset-0 rounded-[3px]"
                              style={{
                                backgroundColor: accentColor,
                                opacity,
                              }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            {/* Legend */}
            <div className="mt-2.5 flex items-center justify-end gap-1.5 text-[10px]" style={{ color: 'var(--text-muted)' }}>
              <span>Vähemmän</span>
              {([0, 1, 2, 3, 4] as const).map((lvl) => (
                <span
                  key={lvl}
                  className="relative inline-block h-2.5 w-2.5 rounded-[3px]"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  {lvl > 0 && (
                    <span
                      className="absolute inset-0 rounded-[2px]"
                      style={{
                        backgroundColor: accentColor,
                        opacity: getHeatmapCellOpacity(lvl),
                      }}
                    />
                  )}
                </span>
              ))}
              <span>Enemmän</span>
            </div>
          </div>
        </div>

        {selectedDay && (
          <div className="bb-subcard mt-2.5 px-3 py-2 text-xs" data-testid="heatmap-day-detail">
            <div className="flex items-center justify-between gap-2 font-bold">
              <span>{selectedDay.date}</span>
              <span style={{ color: 'var(--accent-text)' }}>
                {selectedDay.setsCount} {selectedDay.setsCount === 1 ? 'sarja' : 'sarjaa'}
              </span>
            </div>
            {selectedDay.exerciseNames.length > 0 ? (
              <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                {selectedDay.exerciseNames.join(', ')}
              </p>
            ) : (
              <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Ei kirjattuja sarjoja tänä päivänä.
              </p>
            )}
          </div>
        )}
      </section>

      {/* Weekly Sets by Body Group */}
      <section className="bb-widget p-4" data-testid="body-group-chart">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4" style={{ color: 'var(--accent-text)' }} />
            <h3 className="text-sm font-extrabold">Lihasryhmät viikoittain (8 vk)</h3>
          </div>
          <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            sarjaa / vk
          </span>
        </div>

        {totalBgSets === 0 ? (
          <div className="bb-subcard flex flex-col items-center py-7 text-center">
            <BarChart3 className="mb-1.5 h-5 w-5" style={{ color: 'var(--text-muted)' }} />
            <p className="text-xs font-semibold">Ei sarjoja viimeisen 8 viikon aikana</p>
          </div>
        ) : (
          <>
            <svg
              viewBox={`0 0 ${barChartW} ${barChartH}`}
              className="w-full overflow-visible"
              role="img"
              aria-label={`Treenaajan ${selectedLifter.name} viikoittaiset sarjat lihasryhmittäin`}
            >
              {[0, 0.5, 1].map((t) => {
                const val = Math.round(yMaxBars * t);
                const y = bPadTop + bPlotH - t * bPlotH;
                return (
                  <g key={t}>
                    <line
                      x1={bPadLeft}
                      x2={barChartW - bPadRight}
                      y1={y}
                      y2={y}
                      stroke="var(--border-subtle)"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={bPadLeft - 5}
                      y={y + 3}
                      textAnchor="end"
                      fontSize="9"
                      fill="var(--text-muted)"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              {insights.weeklyBodyGroupSets.map((week, idx) => {
                const cx = bPadLeft + idx * slotW + slotW / 2;
                const x = cx - barW / 2;
                const hUpper = (week.upper / yMaxBars) * bPlotH;
                const hLower = (week.lower / yMaxBars) * bPlotH;
                const hCore = (week.core / yMaxBars) * bPlotH;
                const baseY = bPadTop + bPlotH;
                const yUpper = baseY - hUpper;
                const yLower = yUpper - hLower;
                const yCore = yLower - hCore;
                const isSelected = selectedWeek?.weekStart === week.weekStart;

                return (
                  <g
                    key={week.weekStart}
                    className="cursor-pointer"
                    onClick={() =>
                      setSelectedWeek((prev) =>
                        prev?.weekStart === week.weekStart ? null : week,
                      )
                    }
                  >
                    {/* Invisible full-slot touch target */}
                    <rect
                      x={bPadLeft + idx * slotW}
                      y={bPadTop}
                      width={slotW}
                      height={bPlotH + bPadBottom}
                      fill="transparent"
                    />
                    {isSelected && (
                      <rect
                        x={x - 3}
                        y={bPadTop}
                        width={barW + 6}
                        height={bPlotH}
                        rx="4"
                        fill="var(--accent-soft)"
                      />
                    )}
                    {hUpper > 0 && (
                      <rect
                        x={x}
                        y={yUpper}
                        width={barW}
                        height={hUpper}
                        rx={hLower === 0 && hCore === 0 ? 3 : 0}
                        fill={BODY_GROUP_COLORS.upper}
                      />
                    )}
                    {hLower > 0 && (
                      <rect
                        x={x}
                        y={yLower}
                        width={barW}
                        height={hLower}
                        rx={hCore === 0 ? 3 : 0}
                        fill={BODY_GROUP_COLORS.lower}
                      />
                    )}
                    {hCore > 0 && (
                      <rect
                        x={x}
                        y={yCore}
                        width={barW}
                        height={hCore}
                        rx={3}
                        fill={BODY_GROUP_COLORS.core}
                      />
                    )}
                    <text
                      x={cx}
                      y={barChartH - 6}
                      textAnchor="middle"
                      fontSize="8.5"
                      fill={isSelected ? 'var(--accent-text)' : 'var(--text-muted)'}
                      fontWeight={isSelected ? '700' : '500'}
                    >
                      {week.label}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Legend / Selected Week Breakdown */}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              {(
                [
                  { id: 'upper', label: getExerciseGroupLabel('upper'), color: BODY_GROUP_COLORS.upper },
                  { id: 'lower', label: getExerciseGroupLabel('lower'), color: BODY_GROUP_COLORS.lower },
                  { id: 'core', label: getExerciseGroupLabel('core'), color: BODY_GROUP_COLORS.core },
                ] as const
              ).map((item) => {
                const count = selectedWeek
                  ? selectedWeek[item.id]
                  : insights.bodyGroupTotals[item.id];
                const share = selectedWeek
                  ? selectedWeek.total > 0
                    ? Math.round((count / selectedWeek.total) * 100)
                    : 0
                  : pct(count);
                return (
                  <div key={item.id} className="inline-flex items-center gap-1.5 font-semibold">
                    <span
                      className="h-2.5 w-2.5 rounded-sm"
                      style={{ backgroundColor: item.color }}
                    />
                    <span style={{ color: 'var(--text-secondary)' }}>{item.label}</span>
                    <span style={{ color: 'var(--text-muted)' }}>
                      {count} ({share}%)
                    </span>
                  </div>
                );
              })}
            </div>
            {selectedWeek && (
              <div className="mt-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                Näytetään viikko alk. {selectedWeek.weekStart} (yhteensä {selectedWeek.total} sarjaa)
              </div>
            )}
          </>
        )}
      </section>

      {/* Exercise Sparklines Grid */}
      <section className="bb-widget p-4" data-testid="exercise-sparklines">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4" style={{ color: 'var(--accent-text)' }} />
            <h3 className="text-sm font-extrabold">Liikkeiden trendit</h3>
          </div>
          <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            Napauta avataksesi
          </span>
        </div>

        {insights.exerciseSparklines.length === 0 ? (
          <div className="bb-subcard flex flex-col items-center py-7 text-center">
            <TrendingUp className="mb-1.5 h-5 w-5" style={{ color: 'var(--text-muted)' }} />
            <p className="text-xs font-semibold">Ei vielä kirjattuja liikkeitä</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            {insights.exerciseSparklines.map((spark) => {
              const vals = spark.points.map((p) => p.value);
              const minV = Math.min(...vals);
              const maxV = Math.max(...vals);
              const spanV = Math.max(1, maxV - minV);
              const times = spark.points.map((p) => parseLocalDateMs(p.sessionDate));
              const minT = Math.min(...times);
              const maxT = Math.max(...times);
              const spanT = Math.max(1, maxT - minT);

              const sw = 120;
              const sh = 34;
              const spX = 4;
              const spY = 5;
              const coords = spark.points.map((pt, idx) => {
                const x =
                  spark.points.length === 1
                    ? sw / 2
                    : spX + ((times[idx] - minT) / spanT) * (sw - spX * 2);
                const y =
                  maxV === minV
                    ? sh / 2
                    : spY + (sh - spY * 2) - ((pt.value - minV) / spanV) * (sh - spY * 2);
                return { x, y };
              });

              const poly = coords.map((c) => `${c.x},${c.y}`).join(' ');

              return (
                <button
                  key={spark.exercise.id}
                  type="button"
                  onClick={() =>
                    onInspectExercise(spark.exercise, selectedLifter.id, spark.pullupMode)
                  }
                  className="bb-subcard flex flex-col justify-between p-3 text-left transition hover:opacity-95"
                >
                  <div>
                    <div className="truncate text-xs font-extrabold">{spark.exercise.name}</div>
                    <div className="mt-0.5 flex items-baseline justify-between gap-1">
                      <span
                        className="text-sm font-extrabold"
                        style={{ color: 'var(--accent-text)' }}
                      >
                        {formatWeightNumber(spark.latestValue)} {spark.unit}
                      </span>
                      {spark.deltaValue > 0 && (
                        <span
                          className="rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                          style={{
                            backgroundColor: 'var(--accent-soft)',
                            color: 'var(--accent-text)',
                          }}
                        >
                          +{formatWeightNumber(spark.deltaValue)}
                        </span>
                      )}
                    </div>
                  </div>

                  <svg
                    viewBox={`0 0 ${sw} ${sh}`}
                    className="mt-2 h-8 w-full overflow-visible"
                    aria-hidden="true"
                  >
                    {coords.length > 1 && (
                      <polyline
                        fill="none"
                        stroke={accentColor}
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={poly}
                      />
                    )}
                    {coords.length > 0 && (
                      <circle
                        cx={coords[coords.length - 1].x}
                        cy={coords[coords.length - 1].y}
                        r="3"
                        fill={accentColor}
                      />
                    )}
                  </svg>

                  <div
                    className="mt-1 flex items-center justify-between text-[10px]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span>{spark.totalSets} sarjaa</span>
                    <span>{spark.lastSessionDate.slice(5)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

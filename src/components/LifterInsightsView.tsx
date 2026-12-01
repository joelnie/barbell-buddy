import { useMemo, useState } from 'react';
import { BarChart3, CalendarDays, Flame, TrendingUp } from 'lucide-react';
import { getExerciseGroupLabel } from '../lib/finnish';
import {
  computeLifterInsights,
  formatWeightNumber,
  parseLocalDateMs,
  type HeatmapDay,
  type WeeklyBodyGroupSets,
  type WorkoutDayFocus,
} from '../lib/metrics';
import type { Exercise, Lifter, PullupMode, WorkoutSession, WorkoutSet } from '../types/models';

const BODY_GROUP_COLORS = {
  upper: '#38bdf8',
  lower: '#f97316',
  core: '#a855f7',
} as const;

const WORKOUT_FOCUS_META: Record<
  Exclude<WorkoutDayFocus, 'none'>,
  { label: string; color: string; textColor: string }
> = {
  upper: { label: 'Yläkroppa', color: '#38bdf8', textColor: '#082f49' },
  lower: { label: 'Alakroppa', color: '#f97316', textColor: '#ffffff' },
  core: { label: 'Keskikroppa', color: '#a855f7', textColor: '#ffffff' },
  full_body: { label: 'Koko kroppa', color: '#22c55e', textColor: '#052e16' },
};

const WEEKDAY_HEADERS = ['Ma', 'Ti', 'Ke', 'To', 'Pe', 'La', 'Su'] as const;

interface LifterInsightsViewProps {
  lifters: Lifter[];
  selectedLifterId: string;
  onSelectLifter: (lifterId: string) => void;
  sessions: WorkoutSession[];
  sets: WorkoutSet[];
  exercises: Exercise[];
  onInspectExercise: (exercise: Exercise, lifterId: string, pullupMode?: PullupMode) => void;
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
      heatmapWeekCount: 4,
      weeklyBarWeekCount: 8,
    });
  }, [sessions, sets, exercises, selectedLifter]);

  if (!selectedLifter || !insights) {
    return null;
  }

  const accentColor = selectedLifter.avatarColor || 'var(--accent)';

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

      {/* 4-Week Workout Activity Calendar */}
      <section className="bb-widget p-4" data-testid="consistency-heatmap">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4" style={{ color: 'var(--accent-text)' }} />
            <h3 className="text-sm font-extrabold">Treeniaktiivisuus (4 vk)</h3>
          </div>
          <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            Napauta päivää
          </span>
        </div>

        <div className="space-y-1.5">
          {/* X-axis: Weekdays */}
          <div className="grid grid-cols-[2.75rem_repeat(7,minmax(0,1fr))] items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
              Vko
            </span>
            {WEEKDAY_HEADERS.map((dayName) => (
              <div
                key={dayName}
                className="text-center text-[10px] font-bold"
                style={{ color: 'var(--text-muted)' }}
              >
                {dayName}
              </div>
            ))}
          </div>

          {/* Y-axis: Weeks (oldest -> current week) */}
          {insights.heatmapWeeks.map((week, rowIdx) => (
            <div
              key={week.weekStart}
              className="grid grid-cols-[2.75rem_repeat(7,minmax(0,1fr))] items-center gap-1.5"
            >
              <span
                className="text-[10px] font-bold tabular-nums"
                style={{ color: 'var(--text-muted)' }}
              >
                vk {week.isoWeek}
              </span>

              {week.days.map((day, colIdx) => {
                const isSelected = selectedDay?.date === day.date;
                const focusMeta =
                  day.focus !== 'none' ? WORKOUT_FOCUS_META[day.focus] : null;
                const showMonth = (rowIdx === 0 && colIdx === 0) || day.dayOfMonth === 1;
                const dateLabel = showMonth
                  ? `${day.dayOfMonth}.${day.month}.`
                  : String(day.dayOfMonth);

                return (
                  <button
                    key={day.date}
                    type="button"
                    disabled={day.isFuture}
                    data-focus={day.focus}
                    aria-label={`${day.date}: ${
                      focusMeta ? `${focusMeta.label}, ` : ''
                    }${day.setsCount} sarjaa`}
                    onClick={() =>
                      setSelectedDay((prev) => (prev?.date === day.date ? null : day))
                    }
                    className="flex h-9 w-full items-center justify-center rounded-lg text-[11px] font-bold tabular-nums transition disabled:opacity-30"
                    style={{
                      backgroundColor: focusMeta ? focusMeta.color : 'var(--bg-input)',
                      color: focusMeta ? focusMeta.textColor : 'var(--text-muted)',
                      border: isSelected
                        ? '2px solid var(--text-primary)'
                        : day.isToday
                          ? '2px solid var(--accent)'
                          : '1px solid var(--border-subtle)',
                    }}
                  >
                    {dateLabel}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Focus Legend */}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px]">
          {(['upper', 'lower', 'core', 'full_body'] as const).map((focusKey) => {
            const meta = WORKOUT_FOCUS_META[focusKey];
            return (
              <div key={focusKey} className="inline-flex items-center gap-1.5 font-semibold">
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: meta.color }}
                />
                <span style={{ color: 'var(--text-secondary)' }}>{meta.label}</span>
              </div>
            );
          })}
        </div>

        {selectedDay && (
          <div className="bb-subcard mt-2.5 px-3 py-2 text-xs" data-testid="heatmap-day-detail">
            <div className="flex items-center justify-between gap-2 font-bold">
              <div className="flex items-center gap-2">
                <span>{selectedDay.date}</span>
                {selectedDay.focus !== 'none' && (
                  <span
                    className="rounded-md px-1.5 py-0.5 text-[10px] font-extrabold"
                    style={{
                      backgroundColor: WORKOUT_FOCUS_META[selectedDay.focus].color,
                      color: WORKOUT_FOCUS_META[selectedDay.focus].textColor,
                    }}
                  >
                    {WORKOUT_FOCUS_META[selectedDay.focus].label}
                  </span>
                )}
              </div>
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

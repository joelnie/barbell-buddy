import { useMemo, useState } from 'react';
import { BarChart3, CalendarDays, Flame, TrendingUp, X } from 'lucide-react';
import { groupWorkoutSets } from '../lib/exerciseGrouping';
import { getExerciseGroupLabel, WEEKDAY_HEADERS } from '../lib/finnish';
import {
  computeLifterInsights,
  formatWeightNumber,
  parseLocalDateMs,
  type WorkoutDayFocus,
} from '../lib/metrics';
import type { Exercise, Lifter, WorkoutSession, WorkoutSet } from '../types/models';
import { DayExerciseSets } from './DayExerciseSets';
import { LifterAvatar } from './LifterAvatar';
import { ModalOverlay } from './ModalOverlay';
import { ProgressionChart } from './ProgressionChart';

const BODY_GROUP_COLORS = {
  upper: '#38bdf8',
  lower: '#f97316',
  core: '#a855f7',
} as const;

const WORKOUT_FOCUS_META: Record<
  Exclude<WorkoutDayFocus, 'none'>,
  { label: string; color: string; textColor: string }
> = {
  upper: { label: 'Yläkroppa', color: '#0284c7', textColor: '#090d16' },
  lower: { label: 'Alakroppa', color: '#ea580c', textColor: '#090d16' },
  core: { label: 'Keskikroppa', color: '#9333ea', textColor: '#ffffff' },
  full_body: { label: 'Koko kroppa', color: '#16a34a', textColor: '#090d16' },
};

interface LifterInsightsViewProps {
  lifters: Lifter[];
  selectedLifterId: string;
  onSelectLifter: (lifterId: string) => void;
  sessions: WorkoutSession[];
  sets: WorkoutSet[];
  exercises: Exercise[];
}

export function LifterInsightsView({
  lifters,
  selectedLifterId,
  onSelectLifter,
  sessions,
  sets,
  exercises,
}: LifterInsightsViewProps) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [weekStart, setWeekStart] = useState<string | null>(null);
  const [trendId, setTrendId] = useState<string | null>(null);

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
  const selectedDay = insights.heatmapWeeks
    .flatMap((week) => week.days)
    .find((day) => day.date === selectedDate);
  const selectedWeek = insights.weeklyBodyGroupSets.find((week) => week.weekStart === weekStart);
  const trend = insights.exerciseSparklines.find((spark) => spark.exercise.id === trendId);
  const closeTrend = () => setTrendId(null);

  // Stacked bar chart geometry
  const barChartW = 340;
  const barChartH = 155;
  const bPadLeft = 28;
  const bPadRight = 8;
  const bPadTop = 14;
  const bPadBottom = 26;
  const bPlotW = barChartW - bPadLeft - bPadRight;
  const bPlotH = barChartH - bPadTop - bPadBottom;
  const maxWeekTotal = Math.max(4, ...insights.weeklyBodyGroupSets.map((w) => w.total));
  const yMaxBars = Math.ceil(maxWeekTotal / 5) * 5;
  const weekCount = Math.max(1, insights.weeklyBodyGroupSets.length);
  const slotW = bPlotW / weekCount;
  const barW = Math.min(24, slotW * 0.62);

  const totalBgSets = insights.bodyGroupTotals.total;
  const pct = (count: number) => (totalBgSets > 0 ? Math.round((count / totalBgSets) * 100) : 0);

  return (
    <div className="space-y-4">
      {trend && (
        <ModalOverlay
          aria-labelledby="personal-trend-title"
          onDismiss={closeTrend}
          onClick={(event) => {
            if (event.target === event.currentTarget) closeTrend();
          }}
        >
          <div className="bb-widget w-full max-w-lg p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2 text-sm font-bold">
                <LifterAvatar lifter={selectedLifter} />
                {selectedLifter.name}
              </div>
              <button
                type="button"
                className="bb-icon-button"
                aria-label="Sulje kehityskaavio"
                onClick={closeTrend}
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
            <h3 id="personal-trend-title" className="mt-2 text-base font-bold">
              <span className="sr-only">{selectedLifter.name} · </span>
              {trend.exercise.name}
            </h3>
            <div className="mb-4 mt-2 flex flex-wrap items-end justify-between gap-2">
              <span className="text-sm text-muted">
                {trend.pullupMode === 'bodyweight'
                  ? 'Kehonpaino · paras toistomäärä'
                  : trend.pullupMode === 'assisted'
                    ? 'Kuminauha · paras toistomäärä'
                    : 'Arvioitu 1RM · ennätyskehitys'}
              </span>
              <span className="text-display font-bold text-highlight tabular-nums">
                {formatWeightNumber(trend.latestValue)} {trend.unit}
              </span>
            </div>
            <ProgressionChart
              exerciseName={trend.exercise.name}
              unit={trend.unit}
              series={[{ lifter: selectedLifter, points: trend.points }]}
            />
          </div>
        </ModalOverlay>
      )}

      {/* Lifter Selector */}
      <section className="space-y-4">
        <div
          className="grid grid-cols-2 gap-1 min-[360px]:flex min-[360px]:flex-wrap"
          role="group"
          aria-label="Valitse treenaaja"
        >
          {lifters.map((lifter) => {
            const active = lifter.id === selectedLifter.id;
            return (
              <button
                key={lifter.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectLifter(lifter.id)}
                className={`inline-flex flex-auto items-center justify-center gap-2 rounded-xl px-2 text-xs font-bold transition-colors ${
                  active ? 'bb-pill-active' : 'bb-pill-idle'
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

        <dl className="grid grid-cols-2 gap-y-4 py-2 text-center min-[360px]:grid-cols-4">
          {[
            { label: 'Treenit', value: insights.totalSessions },
            { label: 'Viim. 30 pv', value: insights.sessionsLast30Days },
            { label: 'Putki (vk)', value: insights.currentWeekStreak, streak: true },
            { label: 'Sarjat', value: insights.totalSets },
          ].map(({ label, value, streak }) => (
            <div key={label} className="flex flex-col-reverse items-center gap-1">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="flex items-center gap-1 text-display font-bold tabular-nums">
                {streak && value > 0 && (
                  <Flame className="size-4 text-highlight" aria-hidden="true" />
                )}
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* 4-Week Workout Activity Calendar */}
      <section className="bb-widget bb-calendar py-4" data-testid="consistency-heatmap">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-1 px-4">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4" style={{ color: 'var(--accent-text)' }} />
            <h3 className="text-base font-bold">Treeniaktiivisuus</h3>
          </div>
          <span className="text-xs text-muted">Napauta päivää</span>
        </div>

        <div className="text-center text-xs text-muted">
          {/* X-axis: Weekdays */}
          <div className="bb-week mb-1">
            <span>Vko</span>
            {WEEKDAY_HEADERS.map((dayName) => (
              <span key={dayName}>{dayName}</span>
            ))}
          </div>

          {/* Y-axis: Weeks (oldest -> current week) */}
          {insights.heatmapWeeks.map((week) => (
            <div key={week.weekStart} className="bb-week tabular-nums">
              <span>{week.isoWeek}</span>

              {week.days.map((day) => {
                const isSelected = selectedDay?.date === day.date;
                const focusMeta = day.focus !== 'none' ? WORKOUT_FOCUS_META[day.focus] : null;
                const dateLabel = String(day.dayOfMonth);

                return (
                  <button
                    key={day.date}
                    type="button"
                    disabled={day.isFuture}
                    aria-pressed={isSelected}
                    aria-current={day.isToday ? 'date' : undefined}
                    data-focus={day.focus}
                    aria-label={`${day.date}: ${
                      focusMeta ? `${focusMeta.label}, ` : ''
                    }${day.setsCount} sarjaa`}
                    onClick={() => setSelectedDate(isSelected ? null : day.date)}
                    className="grid place-items-center rounded-xl text-sm font-bold disabled:opacity-40"
                  >
                    <span
                      className="grid size-10 place-items-center rounded-xl"
                      style={{
                        backgroundColor: focusMeta ? focusMeta.color : 'var(--bg-elevated)',
                        color: focusMeta ? focusMeta.textColor : 'var(--text-muted)',
                        border: isSelected
                          ? '2px solid var(--text-primary)'
                          : day.isToday
                            ? '2px solid var(--accent)'
                            : undefined,
                      }}
                    >
                      {dateLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Focus Legend */}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 px-4 text-xs">
          {(['upper', 'lower', 'core', 'full_body'] as const).map((focusKey) => {
            const meta = WORKOUT_FOCUS_META[focusKey];
            return (
              <div key={focusKey} className="inline-flex items-center gap-2 font-bold">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: meta.color }} />
                <span style={{ color: 'var(--text-secondary)' }}>{meta.label}</span>
              </div>
            );
          })}
        </div>

        {selectedDay && (
          <div
            key={selectedDay.date}
            className="bb-subcard mx-3 mt-3 px-3 py-2 text-xs"
            data-testid="heatmap-day-detail"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
              <div className="flex items-center gap-2">
                <span>{selectedDay.date}</span>
                {selectedDay.focus !== 'none' && (
                  <span
                    className="rounded-md px-2 py-1 text-xs font-bold"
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
            {selectedDay.sets.length > 0 ? (
              <div className="mt-2 divide-y divide-subtle border-t border-subtle">
                {groupWorkoutSets(selectedDay.sets).map((group) => (
                  <DayExerciseSets
                    key={group.exerciseId}
                    exercise={exercises.find((ex) => ex.id === group.exerciseId)}
                    sets={group.sets}
                    sessions={sessions}
                  />
                ))}
              </div>
            ) : (
              <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                Ei kirjattuja sarjoja tänä päivänä.
              </p>
            )}
          </div>
        )}
      </section>

      {/* Weekly Sets by Body Group */}
      <section className="bb-widget p-4" data-testid="body-group-chart">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-1">
          <div className="flex items-center gap-2">
            <BarChart3 className="size-4 shrink-0 text-highlight" aria-hidden="true" />
            <h3 className="text-base font-bold">Lihasryhmät viikoittain (8 vk)</h3>
          </div>
          <span className="text-xs text-muted">sarjaa / vk</span>
        </div>

        {totalBgSets === 0 ? (
          <div className="bb-subcard flex flex-col items-center py-7 text-center">
            <BarChart3 className="mb-2 h-5 w-5" style={{ color: 'var(--text-muted)' }} />
            <p className="text-xs font-bold">Ei sarjoja viimeisen 8 viikon aikana</p>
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
                      fontSize="12"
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
                const toggleWeek = () => {
                  setWeekStart(isSelected ? null : week.weekStart);
                };

                return (
                  <g
                    key={week.weekStart}
                    className="cursor-pointer"
                    tabIndex={0}
                    role="button"
                    aria-pressed={isSelected}
                    aria-label={`Viikko ${week.label}: ${week.total} sarjaa`}
                    onClick={toggleWeek}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        toggleWeek();
                      }
                    }}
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
                      fontSize="12"
                      fill={isSelected ? 'var(--accent-text)' : 'var(--text-muted)'}
                      fontWeight={isSelected ? '700' : '400'}
                    >
                      {week.label}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Legend / Selected Week Breakdown */}
            <div className="mt-2 grid gap-2 text-sm tabular-nums">
              {(
                [
                  {
                    id: 'upper',
                    label: getExerciseGroupLabel('upper'),
                    color: BODY_GROUP_COLORS.upper,
                  },
                  {
                    id: 'lower',
                    label: getExerciseGroupLabel('lower'),
                    color: BODY_GROUP_COLORS.lower,
                  },
                  {
                    id: 'core',
                    label: getExerciseGroupLabel('core'),
                    color: BODY_GROUP_COLORS.core,
                  },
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
                  <div key={item.id} className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-sm"
                      style={{ backgroundColor: item.color }}
                    />
                    <span style={{ color: 'var(--text-secondary)' }}>{item.label}</span>
                    <span className="ml-auto font-bold">
                      {count} ({share}%)
                    </span>
                  </div>
                );
              })}
            </div>
            {selectedWeek && (
              <div className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                Näytetään viikko alk. {selectedWeek.weekStart} (yhteensä {selectedWeek.total}{' '}
                sarjaa)
              </div>
            )}
          </>
        )}
      </section>

      {/* Exercise Sparklines Grid */}
      <section className="bb-widget p-4" data-testid="exercise-sparklines">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-1">
          <div className="flex items-center gap-2">
            <TrendingUp className="size-4 shrink-0 text-highlight" aria-hidden="true" />
            <h3 className="text-base font-bold">Liikkeiden trendit (Arvioitu 1RM)</h3>
          </div>
          <span className="text-xs text-muted">Napauta avataksesi</span>
        </div>

        {insights.exerciseSparklines.length === 0 ? (
          <div className="bb-subcard flex flex-col items-center py-7 text-center">
            <TrendingUp className="mb-2 h-5 w-5" style={{ color: 'var(--text-muted)' }} />
            <p className="text-xs font-bold">Ei vielä kirjattuja liikkeitä</p>
          </div>
        ) : (
          <div className="grid gap-3 min-[360px]:grid-cols-2">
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
                  aria-haspopup="dialog"
                  onClick={(event) => {
                    event.currentTarget.focus({ preventScroll: true });
                    setTrendId(spark.exercise.id);
                  }}
                  className="bb-subcard flex flex-col justify-between p-3 text-left transition hover:opacity-95"
                >
                  <div>
                    <div className="text-sm font-bold">{spark.exercise.name}</div>
                    <div className="mt-2 flex flex-wrap items-baseline justify-between gap-1 tabular-nums">
                      <span className="text-base font-bold text-highlight">
                        {formatWeightNumber(spark.latestValue)} {spark.unit}
                      </span>
                      {spark.deltaValue > 0 && (
                        <span
                          className="rounded-md px-1 text-xs font-bold"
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
                    className="mt-1 flex items-center justify-between text-xs"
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

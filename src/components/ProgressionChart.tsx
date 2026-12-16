import { useState } from 'react';
import { formatWeightNumber, parseLocalDateMs, type ProgressionPoint } from '../lib/metrics';
import type { Lifter } from '../types/models';

interface ProgressionChartProps {
  exerciseName: string;
  unit: string;
  series: { lifter: Lifter; points: ProgressionPoint[] }[];
}

const width = 340;
const height = 185;
const left = 44;
const right = width - 16;
const top = 16;
const bottom = height - 30;

export function ProgressionChart({ exerciseName, unit, series }: ProgressionChartProps) {
  const [selection, setSelection] = useState<{ lifterId: string; date: string } | null>(null);
  const selectedSeries = series.find(({ lifter }) => lifter.id === selection?.lifterId);
  const point = selectedSeries?.points.find((p) => p.sessionDate === selection?.date);
  const points = series.flatMap((s) => s.points);
  if (!points.length) return null;

  const dates = points.map((p) => parseLocalDateMs(p.sessionDate));
  const first = Math.min(...dates);
  const last = Math.max(...dates);
  const values = points.map((p) => p.value);
  const yMin = Math.max(0, Math.floor(Math.min(...values) * 0.85));
  const yMax = Math.max(yMin + 1, Math.ceil(Math.max(...values) * 1.1));
  const xFor = (ms: number) =>
    last === first ? (left + right) / 2 : left + ((ms - first) / (last - first)) * (right - left);
  const yFor = (value: number) => bottom - ((value - yMin) / (yMax - yMin)) * (bottom - top);
  const dateTicks = first === last ? [first] : [first, last];
  if (last - first >= 4 * 24 * 60 * 60 * 1000) dateTicks.splice(1, 0, (first + last) / 2);

  return (
    <div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        role="img"
        aria-label={`Liikkeen ${exerciseName} kehityskaavio`}
      >
        {[yMin, (yMin + yMax) / 2, yMax].map((value) => (
          <g key={value}>
            <line
              x1={left}
              x2={right}
              y1={yFor(value)}
              y2={yFor(value)}
              stroke="var(--border-subtle)"
              strokeDasharray="3 3"
            />
            <text
              x={left - 6}
              y={yFor(value) + 4}
              textAnchor="end"
              fontSize="12"
              fill="var(--text-muted)"
            >
              {formatWeightNumber(value)}
            </text>
          </g>
        ))}
        {dateTicks.map((time) => (
          <text
            key={time}
            x={xFor(time)}
            y={height - 6}
            textAnchor={
              first === last
                ? 'middle'
                : time === first
                  ? 'start'
                  : time === last
                    ? 'end'
                    : 'middle'
            }
            fontSize="12"
            fill="var(--text-muted)"
          >
            {new Date(time).toLocaleDateString('fi-FI', { day: 'numeric', month: 'numeric' })}
          </text>
        ))}
        {series.map(({ lifter, points }) => {
          const coords = points.map((pt) => ({
            pt,
            x: xFor(parseLocalDateMs(pt.sessionDate)),
            y: yFor(pt.value),
          }));
          return (
            <g key={lifter.id}>
              {coords.length > 1 && (
                <polyline
                  points={coords.map(({ x, y }) => `${x},${y}`).join(' ')}
                  fill="none"
                  stroke={lifter.avatarColor}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  pointerEvents="none"
                />
              )}
              {coords.map(({ pt, x, y }, index) => {
                const selected =
                  selection?.lifterId === lifter.id && selection.date === pt.sessionDate;
                const toggle = () =>
                  setSelection(selected ? null : { lifterId: lifter.id, date: pt.sessionDate });
                const label = `${lifter.name} ${pt.sessionDate}: ${formatWeightNumber(pt.value)} ${unit}`;
                // On a long plateau a later point's hit area must not cover an earlier one.
                const hitLeft = Math.max(x - 16, index ? (x + coords[index - 1].x) / 2 : 0);
                const hitRight = Math.min(
                  x + 16,
                  coords[index + 1] ? (x + coords[index + 1].x) / 2 : width,
                );
                return (
                  <g
                    key={pt.sessionDate}
                    role="button"
                    tabIndex={0}
                    aria-pressed={selected}
                    aria-label={label}
                    className="cursor-pointer"
                    onClick={toggle}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        toggle();
                      }
                    }}
                  >
                    <title>
                      {label} ({pt.detailLabel})
                    </title>
                    {selected && (
                      <circle
                        cx={x}
                        cy={y}
                        r="8"
                        fill="none"
                        stroke={lifter.avatarColor}
                        strokeWidth="2"
                      />
                    )}
                    <circle
                      cx={x}
                      cy={y}
                      r={selected ? 5 : 4}
                      fill={lifter.avatarColor}
                      stroke="var(--bg-surface)"
                      strokeWidth="1.5"
                    />
                    <rect
                      x={hitLeft}
                      y={y - 16}
                      width={hitRight - hitLeft}
                      height="32"
                      fill="transparent"
                    />
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>

      {point && selectedSeries ? (
        <div
          data-testid="chart-point-tooltip"
          role="status"
          className="bb-subcard mt-3 space-y-1 p-3 text-xs tabular-nums"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold">
              {selectedSeries.lifter.name} · {point.sessionDate}
            </span>
            <span className="text-base font-bold text-highlight">
              {point.rawValue !== undefined && (
                <span className="text-xs text-muted">Päivän 1RM: </span>
              )}
              {formatWeightNumber(point.rawValue ?? point.value)} {unit}
            </span>
          </div>
          <p className="text-secondary">Paras sarja: {point.detailLabel}</p>
          {point.carriedFromDate && (
            <p className="text-muted">
              Ennätys {point.carriedFromDate}: {formatWeightNumber(point.value)} {unit}
            </p>
          )}
        </div>
      ) : (
        <p className="mt-2 text-center text-xs text-muted">
          Napauta pistettä nähdäksesi treenin tiedot
        </p>
      )}
    </div>
  );
}

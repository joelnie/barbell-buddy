import { CalendarDays, Check, Clock, Plus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatLocalDate } from '../lib/dates';
import { WEEKDAY_HEADERS } from '../lib/finnish';
import { getMondayOfWeek, parseLocalDateMs } from '../lib/metrics';

function Barbell() {
  return (
    <svg viewBox="0 0 320 176" aria-hidden="true" className="w-1/3 max-w-28">
      <g transform="translate(160 88) rotate(-14)" stroke="var(--bg-app)" strokeWidth="2">
        <rect x="-105" y="-7" width="210" height="14" rx="4" fill="var(--text-muted)" />
        <path d="M-90 -3h180" stroke="var(--bg-surface)" opacity=".6" />
        {[-1, 1].map((side) => (
          <g key={side} transform={`scale(${side} 1)`}>
            <path d="M18 0h46" strokeWidth="10" strokeDasharray="2 3" opacity=".35" />
            <rect x="73" y="-13" width="48" height="26" rx="5" fill="var(--text-secondary)" />
            <rect x="86" y="-49" width="34" height="98" rx="12" fill="var(--accent)" />
            <ellipse cx="108" rx="15" ry="49" fill="var(--bg-elevated)" />
            <ellipse cx="108" rx="11" ry="42" fill="none" stroke="var(--accent)" strokeWidth="1" />
            <rect x="108" y="-37" width="28" height="74" rx="10" fill="var(--text-muted)" />
            <ellipse cx="126" rx="12" ry="37" fill="var(--bg-elevated)" />
            <ellipse
              cx="126"
              rx="9"
              ry="28"
              fill="none"
              stroke="var(--text-muted)"
              strokeWidth="1"
            />
            <rect x="122" y="-11" width="26" height="22" rx="5" fill="var(--text-secondary)" />
            <ellipse cx="146" rx="5" ry="11" fill="var(--accent)" />
          </g>
        ))}
      </g>
    </svg>
  );
}

interface WorkoutIntroProps {
  date: string;
  greeting: string;
  compact: boolean;
  onStart: () => void;
}

export function WorkoutIntro({ date, greeting, compact, onStart }: WorkoutIntroProps) {
  const { mainUser, completedSessions } = useApp();
  const today = new Date(parseLocalDateMs(date));
  const monday = getMondayOfWeek(today);
  const activeDates = new Set(
    completedSessions
      .filter((session) => mainUser && session.participantIds.includes(mainUser.id))
      .map((session) => session.sessionDate),
  );
  const week = WEEKDAY_HEADERS.map((weekday, index) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + index);
    const key = formatLocalDate(day);
    return { weekday, key, day: day.getDate(), trained: key <= date && activeDates.has(key) };
  });
  const count = week.filter((day) => day.trained).length;

  return (
    <section className={`flex flex-col justify-between gap-4 pt-3 ${compact ? '' : 'bb-intro'}`}>
      <div>
        <div className="mb-3 flex items-center gap-2 text-sm font-bold text-highlight">
          <CalendarDays className="size-4" aria-hidden="true" />
          <time dateTime={date} className="first-letter:uppercase">
            {today.toLocaleDateString('fi-FI', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
          </time>
        </div>
        <h2 data-testid="idle-hero-greeting" className="text-display font-bold text-balance">
          {greeting}
        </h2>
      </div>

      <div className="bb-widget p-4">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm text-muted">Tällä viikolla</h3>
            <p className="text-base font-bold">
              <span className="text-display tabular-nums">{count}</span>{' '}
              {count === 1 ? 'treenipäivä' : 'treenipäivää'}
            </p>
          </div>
          <Barbell />
        </div>
        <ol className="grid grid-cols-7" aria-label="Viikon treenipäivät">
          {week.map(({ weekday, key, day, trained }) => (
            <li key={key} className="flex flex-col items-center gap-2 text-xs text-muted">
              {weekday}
              <time
                dateTime={key}
                aria-current={key === date ? 'date' : undefined}
                aria-label={`${key}${trained ? ', treenipäivä' : ''}`}
                className={`grid size-8 place-items-center rounded-full text-sm font-bold tabular-nums ${
                  trained ? 'bg-[var(--accent)] text-[var(--accent-on-fill)]' : 'bg-elevated'
                } ${key === date ? 'outline-2 outline-offset-2 outline-highlight' : ''}`}
              >
                {trained ? <Check className="size-4" strokeWidth={3} aria-hidden="true" /> : day}
              </time>
            </li>
          ))}
        </ol>
      </div>

      <div>
        <p className="text-sm text-secondary">Treenaa yksin tai yhdessä kavereiden kanssa.</p>
        <button
          type="button"
          onClick={onStart}
          className="bb-btn-primary mt-3 flex w-full items-center justify-center gap-2 py-4 text-base"
        >
          <Plus className="size-5" aria-hidden="true" />
          Uusi treeni
        </button>
        <p className="mt-3 flex items-center justify-center gap-2 text-xs text-muted">
          <Clock className="size-4 shrink-0" aria-hidden="true" />
          Treeni tallentuu automaattisesti klo 23.59.
        </p>
      </div>
    </section>
  );
}

import { CalendarClock, Dumbbell, Settings, TrendingUp } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AppTab } from '../types/models';

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

const NAV_ITEMS: { id: AppTab; label: string; Icon: typeof Dumbbell }[] = [
  { id: 'session', label: 'Treeni', Icon: Dumbbell },
  { id: 'history', label: 'Historia', Icon: CalendarClock },
  { id: 'progress', label: 'Kehitys', Icon: TrendingUp },
  { id: 'settings', label: 'Asetukset', Icon: Settings },
];

export function BottomNav({ activeTab, onSelectTab }: BottomNavProps) {
  const { activeSessionForMainUser } = useApp();

  return (
    <nav
      aria-label="Päänavigaatio"
      className="bb-safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-subtle"
    >
      <div
        role="tablist"
        aria-label="Välilehdet"
        className="mx-auto grid h-full max-w-lg grid-cols-4"
      >
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-label={label}
              aria-description={
                id === 'session' && activeSessionForMainUser ? 'Käynnissä oleva treeni' : undefined
              }
              aria-selected={isActive}
              onClick={() => onSelectTab(id)}
              className={`relative flex flex-col items-center justify-center gap-1 text-xs transition-colors ${
                isActive ? 'font-bold text-highlight' : 'text-muted'
              }`}
            >
              {isActive && (
                <span className="absolute top-0 h-0.5 w-8 rounded-full bg-[var(--accent)]" />
              )}
              <span className="relative">
                <Icon aria-hidden="true" className="size-5" strokeWidth={isActive ? 2.5 : 2} />
                {id === 'session' && activeSessionForMainUser && (
                  <span
                    title="Käynnissä oleva treeni"
                    className="absolute top-0 -right-2 size-2 rounded-full bg-[var(--accent)]"
                  />
                )}
              </span>
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

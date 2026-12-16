import { Dumbbell, ShieldCheck, WifiOff } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AppTab } from '../types/models';
import { LifterAvatar } from './LifterAvatar';

interface HeaderProps {
  onSelectTab: (tab: AppTab) => void;
}

export function Header({ onSelectTab }: HeaderProps) {
  const { mainUser, snapshot } = useApp();

  const isOffline = snapshot.syncStatus === 'offline';

  return (
    <header className="bb-safe-header sticky top-0 z-30 border-b border-subtle backdrop-blur-md">
      <div className="mx-auto flex min-h-14 max-w-lg items-center justify-between gap-2 px-4">
        <div className="flex shrink-0 items-center gap-2">
          <Dumbbell aria-hidden="true" className="size-7 text-highlight" strokeWidth={2.5} />
          <div className="leading-tight">
            <h1 className="text-base leading-tight font-bold tracking-tight">Barbell Buddy</h1>
            <div className="flex items-center gap-1 text-xs text-muted">
              {isOffline ? (
                <>
                  <WifiOff aria-hidden="true" className="size-3 text-danger" />
                  <span>Ei yhteyttä</span>
                </>
              ) : (
                <>
                  <span className="size-1.5 rounded-full bg-[var(--accent)]" />
                  <span>{snapshot.mode === 'supabase' ? 'Pilvisynkronointi' : 'Reaaliajassa'}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {mainUser && (
          <button
            type="button"
            onClick={() => onSelectTab('settings')}
            aria-label={`Nykyinen käyttäjä: ${mainUser.name}. Avaa asetukset napauttamalla`}
            className="flex min-w-0 items-center justify-end gap-2 rounded-full text-sm font-bold transition active:scale-95"
          >
            {mainUser.isAdmin && (
              <ShieldCheck className="size-4 shrink-0 text-highlight" aria-label="Ylläpitäjä" />
            )}
            <span className="truncate">{mainUser.name}</span>
            <LifterAvatar lifter={mainUser} />
          </button>
        )}
      </div>
    </header>
  );
}

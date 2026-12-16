import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Dumbbell } from 'lucide-react';
import { AdminUnlockModal } from './components/AdminUnlockModal';
import { BottomNav } from './components/BottomNav';
import { CrewAuthScreen } from './components/CrewAuthScreen';
import { Header } from './components/Header';
import { HistoryTab } from './components/HistoryTab';
import { OnboardingModal } from './components/OnboardingModal';
import { ProgressTab } from './components/ProgressTab';
import { SessionTab } from './components/SessionTab';
import { SettingsTab } from './components/SettingsTab';
import { AppProvider, useApp } from './context/AppContext';
import { ThemeProvider } from './context/ThemeContext';
import type { AppTab, DataStore } from './types/models';

function AppShell() {
  const { snapshot, isReady } = useApp();
  const [activeTab, setActiveTab] = useState<AppTab>('session');
  const tabScrollPositionsRef = useRef<Record<AppTab, number>>({
    session: 0,
    history: 0,
    progress: 0,
    settings: 0,
  });

  const handleSelectTab = useCallback(
    (nextTab: AppTab) => {
      if (nextTab === activeTab) return;
      tabScrollPositionsRef.current[activeTab] = window.scrollY;
      setActiveTab(nextTab);
    },
    [activeTab],
  );

  useLayoutEffect(() => {
    const targetY = tabScrollPositionsRef.current[activeTab] ?? 0;
    if (window.scrollY !== targetY && typeof window.scrollTo === 'function') {
      try {
        window.scrollTo(0, targetY);
      } catch {
        // Ignore in non-browser environments (e.g. jsdom)
      }
    }
  }, [activeTab]);

  if (!isReady) {
    return (
      <div
        role="status"
        className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-sm text-muted"
      >
        <Dumbbell aria-hidden="true" className="size-8 animate-pulse text-highlight" />
        Ladataan Barbell Buddya…
      </div>
    );
  }

  if (snapshot.authRequired) {
    return <CrewAuthScreen />;
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <Header onSelectTab={handleSelectTab} />

      <main className="bb-safe-main mx-auto w-full max-w-lg flex-1 px-4 pt-3">
        {activeTab === 'session' && <SessionTab />}
        {activeTab === 'history' && <HistoryTab />}
        {activeTab === 'progress' && <ProgressTab />}
        {activeTab === 'settings' && <SettingsTab />}
      </main>

      <BottomNav activeTab={activeTab} onSelectTab={handleSelectTab} />
      <OnboardingModal />
      <AdminUnlockModal />
    </div>
  );
}

export interface BarbellBuddyAppProps {
  store?: DataStore;
  mainUserStorageKey?: string;
}

export function App({ store, mainUserStorageKey }: BarbellBuddyAppProps = {}) {
  return (
    <ThemeProvider>
      <AppProvider store={store} mainUserStorageKey={mainUserStorageKey}>
        <AppShell />
      </AppProvider>
    </ThemeProvider>
  );
}

export default App;

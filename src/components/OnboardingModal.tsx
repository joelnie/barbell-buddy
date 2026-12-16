import { ChevronRight, Dumbbell, Lock } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { LifterAvatar } from './LifterAvatar';
import { ModalOverlay } from './ModalOverlay';

export function OnboardingModal() {
  const { snapshot, mainUser, requestSwitchMainUser } = useApp();

  if (mainUser) return null;

  return (
    <ModalOverlay aria-labelledby="onboarding-title" className="z-40">
      <div className="bb-widget w-full max-w-sm p-6">
        <div className="mb-6">
          <div className="mb-6 flex items-center gap-2 text-base font-bold tracking-tight">
            <Dumbbell className="size-6 text-highlight" aria-hidden="true" strokeWidth={2.5} />
            Barbell Buddy
          </div>
          <h2 id="onboarding-title" className="text-display font-bold text-balance">
            Kuka käyttää tätä puhelinta?
          </h2>
          <p className="mt-2 text-sm text-secondary">
            Valitse pääkäyttäjä. Voit vaihtaa käyttäjää myöhemmin asetuksissa.
          </p>
        </div>

        <div className="space-y-2">
          {snapshot.lifters.map((lifter) => (
            <button
              key={lifter.id}
              type="button"
              onClick={() => requestSwitchMainUser(lifter)}
              className="bb-subcard flex w-full items-center gap-3 p-3 text-left transition active:scale-[0.99]"
            >
              <LifterAvatar lifter={lifter} size="size-10" />
              <span className="min-w-0 flex-1">
                <span className="text-base font-bold">{lifter.name}</span>
                {lifter.isAdmin && (
                  <span className="block text-xs text-muted">Ylläpitäjä · PIN-koodi vaaditaan</span>
                )}
              </span>
              {lifter.isAdmin ? (
                <Lock className="size-4 shrink-0 text-muted" aria-hidden="true" />
              ) : (
                <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
              )}
            </button>
          ))}
        </div>
      </div>
    </ModalOverlay>
  );
}

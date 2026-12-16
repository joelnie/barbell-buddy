import { useState, type FormEvent } from 'react';
import { Dumbbell, KeyRound } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function CrewAuthScreen() {
  const { store, snapshot } = useApp();
  const [email, setEmail] = useState(snapshot.crewEmail ?? 'crew@barbellbuddy.app');
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!store.signInCrew) return;
    setError(null);
    setSubmitting(true);
    try {
      await store.signInCrew(passcode, email);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Porukan salasanan tarkistus epäonnistui.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="bb-widget w-full max-w-sm p-6">
        <div className="mb-6">
          <Dumbbell className="mb-4 size-8 text-highlight" aria-hidden="true" strokeWidth={2.5} />
          <h1 className="text-display font-bold">Barbell Buddy</h1>
          <p className="mt-2 text-sm text-secondary">
            Yhdistä puhelin treeniporukan yhteisellä salasanalla. Treenit päivittyvät reaaliajassa.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="crew-email" className="mb-1 block text-xs font-bold">
              Porukan tilin sähköposti
            </label>
            <input
              id="crew-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="bb-input w-full px-3 py-3"
              required
            />
          </div>

          <div>
            <label htmlFor="crew-passcode" className="mb-1 block text-xs font-bold">
              Yhteinen porukan salasana
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
              <input
                id="crew-passcode"
                type="password"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Syötä porukan salasana"
                className="bb-input w-full py-3 pr-3 pl-10"
                required
              />
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl px-3 py-2 text-xs font-bold"
              style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !passcode.trim()}
            className="bb-btn-primary w-full py-4 text-base"
          >
            {submitting ? 'Yhdistetään…' : 'Yhdistä puhelin'}
          </button>
        </form>
      </div>
    </div>
  );
}

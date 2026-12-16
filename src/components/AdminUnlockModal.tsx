import { useEffect, useState, type FormEvent } from 'react';
import { Delete, Lock, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ModalOverlay } from './ModalOverlay';

export function AdminUnlockModal() {
  const { pendingAdminTarget, cancelAdminUnlock, completeAdminUnlockWithPin } = useApp();

  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!pendingAdminTarget) {
      setPin('');
      setError(null);
      setBusy(false);
    }
  }, [pendingAdminTarget]);

  if (!pendingAdminTarget) return null;

  const submitPin = async (candidate: string) => {
    if (candidate.length !== 4 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const ok = await completeAdminUnlockWithPin(candidate);
      if (!ok) {
        setError('Väärä PIN-koodi. Yritä uudelleen.');
        setPin('');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDigit = (digit: string) => {
    if (busy || pin.length >= 4) return;
    const next = `${pin}${digit}`;
    setPin(next);
    setError(null);
    if (next.length === 4) {
      void submitPin(next);
    }
  };

  const handleBackspace = () => {
    if (busy) return;
    setPin((prev) => prev.slice(0, -1));
    setError(null);
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitPin(pin);
  };

  return (
    <ModalOverlay
      aria-labelledby="admin-unlock-title"
      className="z-50"
      onDismiss={cancelAdminUnlock}
    >
      <div className="bb-widget relative w-full max-w-xs p-6">
        <button
          type="button"
          onClick={cancelAdminUnlock}
          aria-label="Peruuta ylläpitäjän kirjautuminen"
          className="bb-icon-button absolute top-2 right-2"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-4 flex flex-col items-center text-center">
          <Lock className="mb-3 size-6 text-highlight" aria-hidden="true" />
          <h2 id="admin-unlock-title" className="text-base font-bold">
            Vaihda käyttäjäksi {pendingAdminTarget.name}
          </h2>
          <p className="mt-1 text-sm text-muted">Syötä ylläpitäjän 4-numeroinen PIN-koodi.</p>
        </div>

        <form onSubmit={handleFormSubmit}>
          <label htmlFor="joel-pin-input" className="sr-only">
            Joelin ylläpitäjän PIN-koodi
          </label>
          <input
            id="joel-pin-input"
            aria-label="Joelin ylläpitäjän PIN-koodi"
            type="password"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={4}
            value={pin}
            onChange={(e) => {
              const cleaned = e.target.value.replace(/\D/g, '').slice(0, 4);
              setPin(cleaned);
              setError(null);
              if (cleaned.length === 4) {
                void submitPin(cleaned);
              }
            }}
            placeholder="••••"
            className="bb-input mb-3 w-full py-3 text-center font-bold tracking-[0.55em]"
          />

          {error && (
            <p
              role="alert"
              className="mb-3 rounded-xl px-3 py-2 text-center text-xs font-bold"
              style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
            >
              {error}
            </p>
          )}

          <div className="grid grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleDigit(d)}
                disabled={busy}
                className="bb-subcard py-3 text-base font-bold transition active:scale-95"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setPin('');
                setError(null);
              }}
              disabled={busy}
              className="bb-subcard py-3 text-xs font-bold transition active:scale-95"
              style={{ color: 'var(--text-muted)' }}
            >
              Tyhjennä
            </button>
            <button
              type="button"
              onClick={() => handleDigit('0')}
              disabled={busy}
              className="bb-subcard py-3 text-base font-bold transition active:scale-95"
            >
              0
            </button>
            <button
              type="button"
              onClick={handleBackspace}
              disabled={busy}
              aria-label="Poista PIN-numero"
              className="bb-subcard flex items-center justify-center py-3 transition active:scale-95"
            >
              <Delete className="h-4 w-4" />
            </button>
          </div>

          <button
            type="submit"
            disabled={busy || pin.length !== 4}
            className="bb-btn-primary mt-4 w-full py-3 text-sm"
          >
            {busy ? 'Tarkistetaan…' : 'Avaa lukitus'}
          </button>
        </form>
      </div>
    </ModalOverlay>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';

type HealthState = { checking: boolean; ok: boolean; message?: string };

export function ApiHealthBanner() {
  const [state, setState] = useState<HealthState>({ checking: true, ok: false });

  const check = useCallback(async () => {
    setState({ checking: true, ok: false });
    try {
      const health = await api.health();
      setState({ checking: false, ok: health.status === 'ok' });
    } catch (error) {
      setState({
        checking: false,
        ok: false,
        message: error instanceof Error ? error.message : 'The API is unreachable.',
      });
    }
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  if (state.checking || state.ok) return null;

  const isPagesPreview = window.location.hostname.endsWith('github.io');

  return (
    <div role="alert" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      <p className="font-semibold">The API is unreachable.</p>
      <p className="mt-1">{state.message ?? 'Check that the API is running and reachable.'}</p>
      {isPagesPreview && (
        <p className="mt-1">
          GitHub Pages is a static preview and does not run the API. Sign-up and sign-in need the full deployment
          (Docker/VPS) or a hosted API.
        </p>
      )}
      <button type="button" className="mt-2 font-semibold text-amber-900 underline" onClick={() => void check()}>
        Retry
      </button>
    </div>
  );
}
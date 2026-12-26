import { useEffect, useRef, useState } from 'react';
import { ApiError, api } from '../api/client';
import { renderGoogleButton } from '../auth/google';

type GoogleSignInProps = {
  onSuccess: () => void;
};

export function GoogleSignIn({ onSuccess }: GoogleSignInProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onSuccessRef = useRef(onSuccess);
  const [clientId, setClientId] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    onSuccessRef.current = onSuccess;
  }, [onSuccess]);

  useEffect(() => {
    let cancelled = false;

    api.config()
      .then((config) => {
        if (!cancelled) setClientId(config.googleClientId);
      })
      .catch(() => {
        if (!cancelled) setError('Could not load sign-in options.');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!clientId || !containerRef.current) return;

    const container = containerRef.current;
    let cancelled = false;

    void renderGoogleButton(
      container,
      clientId,
      async (credential) => {
        try {
          await api.googleLogin(credential);
          if (!cancelled) onSuccessRef.current();
        } catch (err) {
          if (!cancelled) {
            setError(err instanceof ApiError ? err.message : 'Google sign-in failed.');
          }
        }
      },
      () => cancelled,
    ).catch((err: unknown) => {
      if (!cancelled) {
        setError(err instanceof Error ? err.message : 'Google sign-in could not be loaded.');
      }
    });

    return () => {
      cancelled = true;
      container.innerHTML = '';
    };
  }, [clientId]);

  if (!clientId) return null;

  return (
    <div className="mt-6">
      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-slate-200" />
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">or</span>
        <div className="h-px flex-1 bg-slate-200" />
      </div>
      <div ref={containerRef} className="mt-4 flex justify-center" />
      {error && <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
    </div>
  );
}
import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { ApiError, API_SETUP_REQUIRED } from '../api/client';
import { GoogleSignIn } from '../components/GoogleSignIn';
import { ApiHealthBanner } from '../components/ApiHealthBanner';
import { ApiSetup } from '../components/ApiSetup';

export function Login() {
  const { login, user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) return <Navigate to="/dashboard" replace />;
  if (API_SETUP_REQUIRED) return <ApiSetup />;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(form);
      navigate((location.state as { from?: string } | null)?.from ?? '/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not sign in.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden bg-slate-900 p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <Link to="/" className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-700 text-sm font-black">SP</span>
          <span className="text-base font-bold">StockPulse</span>
        </Link>
        <div>
          <h2 className="text-3xl font-extrabold leading-tight">Inventory clarity,<br />without the spreadsheet shuffle.</h2>
          <p className="mt-4 text-slate-300">Sign in to your workspace and see live stock, low-stock alerts, and supplier context.</p>
        </div>
        <div className="text-sm text-slate-400">Built for retail, e-commerce, wholesale, and manufacturing.</div>
      </div>

      <div className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8">
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Sign in</h1>
            <p className="mt-2 text-slate-600">Use your workspace email and password.</p>
          </div>
          <ApiHealthBanner />

          <form className="card space-y-4 p-6" onSubmit={submit}>
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                className="input"
                value={form.email}
                onChange={(e) => setForm((c) => ({ ...c, email: e.target.value }))}
                required
              />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                className="input"
                value={form.password}
                onChange={(e) => setForm((c) => ({ ...c, password: e.target.value }))}
                required
              />
            </div>

            {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}

            <button type="submit" className="btn-primary w-full" disabled={submitting}>
              {submitting ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <GoogleSignIn
            onSuccess={() =>
              navigate((location.state as { from?: string } | null)?.from ?? '/dashboard', {
                replace: true,
              })
            }
          />

          <p className="mt-6 text-center text-sm text-slate-600">
            New to StockPulse? <Link to="/signup" className="font-semibold text-brand-700">Create an account</Link>
          </p>
        </div>
      </div>
    </div>
  );
}

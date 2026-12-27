import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { ApiError, API_SETUP_REQUIRED } from '../api/client';
import { GoogleSignIn } from '../components/GoogleSignIn';
import { ApiHealthBanner } from '../components/ApiHealthBanner';
import { ApiSetup } from '../components/ApiSetup';

export function Signup() {
  const { signup, user, loading } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    organizationName: '',
    name: '',
    email: '',
    password: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) return <Navigate to="/dashboard" replace />;
  if (API_SETUP_REQUIRED) return <ApiSetup />;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await signup(form);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create your workspace.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden bg-gradient-to-br from-brand-700 to-brand-900 p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <Link to="/" className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/20 text-sm font-black">SP</span>
          <span className="text-base font-bold">StockPulse</span>
        </Link>
        <div>
          <h2 className="text-3xl font-extrabold leading-tight">Your inventory,<br />your organization,<br />your rules.</h2>
          <p className="mt-4 text-brand-100">Every workspace is isolated. Owners control settings; staff get a focused view.</p>
        </div>
        <div className="text-sm text-brand-200">Start free. No credit card.</div>
      </div>

      <div className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8">
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Create your workspace</h1>
            <p className="mt-2 text-slate-600">Start with a free account. You can add products and suppliers right away.</p>
          </div>
          <ApiHealthBanner />

          <form className="card space-y-4 p-6" onSubmit={submit}>
            <div>
              <label className="label" htmlFor="org">Company / organization name</label>
              <input id="org" className="input" value={form.organizationName} onChange={(e) => setForm((c) => ({ ...c, organizationName: e.target.value }))} required />
            </div>
            <div>
              <label className="label" htmlFor="name">Your name</label>
              <input id="name" className="input" value={form.name} onChange={(e) => setForm((c) => ({ ...c, name: e.target.value }))} required />
            </div>
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input id="email" type="email" autoComplete="email" className="input" value={form.email} onChange={(e) => setForm((c) => ({ ...c, email: e.target.value }))} required />
            </div>
            <div>
              <label className="label" htmlFor="password">Password (min 10 characters)</label>
              <input id="password" type="password" autoComplete="new-password" className="input" value={form.password} onChange={(e) => setForm((c) => ({ ...c, password: e.target.value }))} minLength={10} required />
            </div>

            {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}

            <button type="submit" className="btn-primary w-full" disabled={submitting}>
              {submitting ? 'Creating workspace…' : 'Create free account'}
            </button>
          </form>

          <GoogleSignIn onSuccess={() => navigate('/dashboard', { replace: true })} />

          <p className="mt-6 text-center text-sm text-slate-600">
            Already have a workspace? <Link to="/login" className="font-semibold text-brand-700">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}

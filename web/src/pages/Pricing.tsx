import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';

type Plan = {
  name: string;
  monthly: number;
  annual: number;
  description: string;
  features: string[];
  cta: string;
  featured?: boolean;
  lifetime?: boolean;
  enterprise?: boolean;
};

const plans: Plan[] = [
  {
    name: 'Free',
    monthly: 0,
    annual: 0,
    description: 'For a small team testing a cleaner inventory process.',
    features: ['Up to 3 products', 'Stock movements', 'Low-stock alerts', 'CSV export', 'One workspace'],
    cta: 'Start free',
  },
  {
    name: 'Pro',
    monthly: 39,
    annual: 390,
    description: 'For growing retailers and e-commerce sellers.',
    features: [
      'Unlimited products and users',
      'Supplier lead times',
      'CSV import/export',
      'Dashboard KPIs and trends',
      'Priority support',
    ],
    cta: 'Start 14-day trial',
    featured: true,
  },
  {
    name: 'Lifetime Pro',
    monthly: 299,
    annual: 299,
    description: 'One payment for Pro features, with no recurring charge.',
    features: ['Everything in Pro', 'No recurring charges', 'Perpetual access for this workspace'],
    cta: 'Buy Lifetime Pro',
    lifetime: true,
  },
  {
    name: 'Enterprise',
    monthly: 149,
    annual: 1490,
    description: 'For wholesalers, manufacturers, and multi-site operations.',
    features: ['Everything in Pro', 'Advanced onboarding', 'Audit-ready movement history', 'Dedicated success manager'],
    cta: 'Contact sales',
    enterprise: true,
  },
];

export function Pricing() {
  const [annual, setAnnual] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const { user } = useAuth();
  const navigate = useNavigate();

  async function choose(plan: 'pro' | 'lifetime', interval?: 'monthly' | 'annual') {
    if (!user) {
      navigate('/signup');
      return;
    }
    if (user.role !== 'owner') {
      setError('Only the workspace owner can choose a plan.');
      return;
    }

    setBusy(`${plan}:${interval ?? 'monthly'}`);
    setError('');
    try {
      const { url } = await api.billing.checkout(plan, interval);
      window.location.href = url;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start checkout.');
      setBusy(null);
    }
  }

  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-slate-200">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-700 text-sm font-black text-white">SP</span>
            <span className="text-base font-bold">StockPulse</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link to="/login" className="btn-secondary hidden sm:inline-flex">Sign in</Link>
            <Link to="/signup" className="btn-primary">Start free</Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <div className="eyebrow">Pricing</div>
          <h1 className="mt-3 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            Simple plans that scale with your inventory.
          </h1>
          <p className="mt-4 text-lg text-slate-600">
            Start free for a small catalog, or try Pro for 14 days. Move up when you need unlimited products,
            users, and supplier tracking.
          </p>
          <div className="mt-6 inline-flex items-center rounded-xl bg-slate-100 p-1">
            <button
              onClick={() => setAnnual(false)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold ${annual ? 'text-slate-600' : 'bg-white text-slate-900 shadow-sm'}`}
            >
              Monthly
            </button>
            <button
              onClick={() => setAnnual(true)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold ${annual ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              Annual <span className="text-xs text-emerald-700">2 months free</span>
            </button>
          </div>
        </div>

        {error && <div className="mx-auto mt-8 max-w-3xl rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}

        <div className="mt-12 grid gap-6 lg:grid-cols-2 xl:grid-cols-4">
          {plans.map((plan) => {
            const price = plan.lifetime ? plan.monthly : annual ? plan.annual : plan.monthly;
            const isEnterprise = Boolean(plan.enterprise);
            const isLifetime = Boolean(plan.lifetime);

            return (
              <div
                key={plan.name}
                className={`card relative flex flex-col p-6 ${plan.featured ? 'ring-2 ring-brand-600/60' : ''}`}
              >
                {plan.featured && (
                  <span className="absolute -top-3 left-6 rounded-full bg-brand-700 px-3 py-1 text-xs font-semibold text-white">
                    Most popular
                  </span>
                )}
                <h2 className="text-lg font-semibold text-slate-900">{plan.name}</h2>
                <p className="mt-1 min-h-10 text-sm text-slate-500">{plan.description}</p>

                <div className="mt-6 flex items-end gap-1">
                  <span className="text-4xl font-extrabold tracking-tight text-slate-900">${price}</span>
                  <span className="pb-1 text-sm text-slate-500">{isLifetime ? 'one-time' : isEnterprise ? '/month' : '/month'}</span>
                </div>

                {!isLifetime && !isEnterprise && price > 0 && annual && (
                  <div className="text-xs text-slate-500">billed annually (${price * 12}/year)</div>
                )}
                {plan.name === 'Pro' && <div className="text-xs text-brand-700">14-day free trial</div>}

                <ul className="mt-6 flex-1 space-y-3 text-sm text-slate-600">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex gap-2">
                      <span className="text-brand-700">✓</span>
                      {feature}
                    </li>
                  ))}
                </ul>

                {isEnterprise ? (
                  <a
                    className={`mt-8 ${plan.featured ? 'btn-primary' : 'btn-secondary'} w-full`}
                    href="mailto:hello@stockpulse.example?subject=StockPulse%20Enterprise"
                  >
                    {plan.cta}
                  </a>
                ) : plan.name === 'Free' ? (
                  user ? (
                    <Link to="/dashboard" className="btn-secondary mt-8 w-full">
                      Go to dashboard
                    </Link>
                  ) : (
                    <Link to="/signup" className="btn-secondary mt-8 w-full">
                      {plan.cta}
                    </Link>
                  )
                ) : (
                  <button
                    className={`mt-8 ${plan.featured ? 'btn-primary' : 'btn-secondary'} w-full`}
                    onClick={() => choose(isLifetime ? 'lifetime' : 'pro', isLifetime ? undefined : annual ? 'annual' : 'monthly')}
                    disabled={busy !== null}
                  >
                    {busy?.startsWith(isLifetime ? 'lifetime' : 'pro') ? 'Opening…' : plan.cta}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-2">
          <section className="card p-6">
            <h2 className="text-lg font-semibold text-slate-900">FAQ</h2>
            <div className="mt-4 space-y-4 text-sm text-slate-700">
              <div>
                <strong className="text-slate-900">What happens when the trial ends?</strong>
                <p>If you do not choose a plan, the workspace stays on the free plan with up to 3 products.</p>
              </div>
              <div>
                <strong className="text-slate-900">Can I cancel or change my plan?</strong>
                <p>Yes. The Stripe billing portal lets you cancel, upgrade, downgrade, or update your card.</p>
              </div>
              <div>
                <strong className="text-slate-900">What does Lifetime Pro include?</strong>
                <p>All Pro features for this workspace, with no recurring charge. It is a one-time purchase.</p>
              </div>
            </div>
          </section>

          <section className="card p-6">
            <h2 className="text-lg font-semibold text-slate-900">Good to know</h2>
            <ul className="mt-4 space-y-2 text-sm text-slate-700">
              <li>Prices are in USD. Taxes, if applicable, are calculated at checkout.</li>
              <li>Trials are 14 days on Pro and do not require a card.</li>
              <li>Lifetime Pro is a one-time purchase and is not refundable after 14 days except where required by law.</li>
              <li>Enterprise is quoted per site and includes onboarding.</li>
            </ul>
          </section>
        </div>

        <p className="mt-8 text-center text-sm text-slate-500">
          All plans include multi-tenant isolation, role-based access, and audit-ready stock movements.
        </p>
      </main>
    </div>
  );
}
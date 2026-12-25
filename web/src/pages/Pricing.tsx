import { useState } from 'react';
import { Link } from 'react-router-dom';

const plans = [
  {
    name: 'Free',
    monthly: 0,
    annual: 0,
    description: 'For small teams testing a cleaner inventory process.',
    features: ['Up to 3 products', 'Up to 2 users', 'Stock movements', 'Low-stock alerts', 'CSV export'],
    cta: 'Start free',
  },
  {
    name: 'Pro',
    monthly: 39,
    annual: 390,
    description: 'For growing retailers and e-commerce sellers.',
    features: ['Unlimited products', 'Unlimited users', 'Supplier lead times', 'CSV import/export', 'Dashboard KPIs & trends', 'Priority support'],
    cta: 'Start 14-day trial',
    featured: true,
  },
  {
    name: 'Enterprise',
    monthly: 149,
    annual: 1490,
    description: 'For wholesalers, manufacturers, and multi-site operations.',
    features: ['Everything in Pro', 'Advanced onboarding', 'Audit-ready movement history', 'SSO/SAML roadmap', 'Dedicated success manager'],
    cta: 'Talk to sales',
  },
];

export function Pricing() {
  const [annual, setAnnual] = useState(true);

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
          <h1 className="mt-3 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">Simple plans that scale with your inventory.</h1>
          <p className="mt-4 text-lg text-slate-600">Start free for a limited catalog. Move to Pro when you need unlimited products, users, and supplier tracking.</p>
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

        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {plans.map((plan) => {
            const price = annual ? plan.annual : plan.monthly;
            return (
              <div
                key={plan.name}
                className={`card relative flex flex-col p-6 ${plan.featured ? 'ring-2 ring-brand-600/60' : ''}`}
              >
                {plan.featured && <span className="absolute -top-3 left-6 rounded-full bg-brand-700 px-3 py-1 text-xs font-semibold text-white">Most popular</span>}
                <h2 className="text-lg font-semibold text-slate-900">{plan.name}</h2>
                <p className="mt-1 text-sm text-slate-500">{plan.description}</p>
                <div className="mt-6 flex items-end gap-1">
                  <span className="text-4xl font-extrabold tracking-tight text-slate-900">${price}</span>
                  <span className="pb-1 text-sm text-slate-500">/month</span>
                </div>
                {annual && price > 0 && <div className="text-xs text-slate-500">billed annually (${price * 12}/year)</div>}
                <ul className="mt-6 flex-1 space-y-3 text-sm text-slate-600">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex gap-2">
                      <span className="text-brand-700">✓</span>{feature}
                    </li>
                  ))}
                </ul>
                <Link
                  to="/signup"
                  className={`mt-8 ${plan.featured ? 'btn-primary' : 'btn-secondary'} w-full`}
                >
                  {plan.cta}
                </Link>
              </div>
            );
          })}
        </div>

        <p className="mt-8 text-center text-sm text-slate-500">
          All plans include multi-tenant isolation, role-based access, and audit-ready stock movements. Prices in USD.
        </p>
      </main>
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import type { BillingStatus } from '../api/types';

const PLAN_LABEL: Record<BillingStatus['plan'], string> = {
  free: 'Free',
  pro: 'Pro',
  enterprise: 'Enterprise',
};

function formatDate(value: string | null): string | null {
  if (!value) return null;
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value));
}

function daysUntil(value: string | null): number | null {
  if (!value) return null;
  return Math.max(0, Math.ceil((new Date(value).getTime() - Date.now()) / 86_400_000));
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

export function Billing() {
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setStatus(await api.billing.status());
    } catch (err) {
      setError(errorMessage(err, 'Could not load billing.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // After returning from Checkout, the webhook may land a moment later.
  useEffect(() => {
    if (!searchParams.get('session_id')) return;
    const timer = setTimeout(() => void load(), 2500);
    return () => clearTimeout(timer);
  }, [searchParams, load]);

  async function startCheckout(plan: 'pro' | 'lifetime', interval?: 'monthly' | 'annual') {
    setBusy(`checkout:${plan}:${interval ?? 'monthly'}`);
    try {
      const { url } = await api.billing.checkout(plan, interval);
      window.location.href = url;
    } catch (err) {
      setError(errorMessage(err, 'Could not start checkout.'));
      setBusy('');
    }
  }

  async function openPortal() {
    setBusy('portal');
    try {
      const { url } = await api.billing.portal();
      window.location.href = url;
    } catch (err) {
      setError(errorMessage(err, 'Could not open the billing portal.'));
      setBusy('');
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <div className="eyebrow">Billing</div>
          <div className="mt-2 h-8 w-64 animate-pulse rounded-lg bg-slate-200" />
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="card h-64 animate-pulse" />
          <div className="card h-64 animate-pulse" />
          <div className="card h-64 animate-pulse" />
        </div>
      </div>
    );
  }

  if (!status) {
    return (
      <div className="card max-w-xl p-6">
        <h1 className="text-2xl font-bold text-slate-900">Billing</h1>
        <p className="mt-2 text-sm text-rose-700">{error || 'Billing is unavailable.'}</p>
        <button className="btn-secondary mt-4" onClick={() => void load()}>
          Try again
        </button>
      </div>
    );
  }

  const trialDays = daysUntil(status.trialEndsAt);
  const renewal = formatDate(status.currentPeriodEnd);
  const paid = status.lifetimePro || status.plan === 'pro' || status.plan === 'enterprise';
  const active = status.lifetimePro || status.status === 'active' || status.status === 'trial';
  const locked = paid && !active;

  let banner: { tone: 'emerald' | 'amber' | 'rose' | 'slate'; title: string; body: string } | null = null;

  if (status.lifetimePro) {
    banner = {
      tone: 'emerald',
      title: 'Lifetime Pro is active',
      body: 'Thank you for your one-time purchase. This includes Pro features with no recurring charge.',
    };
  } else if (status.status === 'past_due') {
    banner = {
      tone: 'rose',
      title: 'Payment past due',
      body: 'Your access is in a grace period. Update your payment method to avoid interruption.',
    };
  } else if (status.status === 'canceled' || status.status === 'unpaid' || status.status === 'incomplete') {
    banner = {
      tone: 'rose',
      title: 'Your plan is not active',
      body: 'Choose a plan to restore Pro features and unlimited products.',
    };
  } else if (status.status === 'trial' && trialDays !== null && trialDays <= 7) {
    banner = {
      tone: 'amber',
      title: `Your trial ends in ${trialDays} day${trialDays === 1 ? '' : 's'}`,
      body: 'Add a payment method to keep Pro features and unlimited products after the trial.',
    };
  } else if (status.plan === 'free') {
    banner = {
      tone: 'slate',
      title: 'Free plan',
      body: `You are using ${status.limits.products.used} of ${status.limits.products.max ?? 3} products. Upgrade when you need more.`,
    };
  }

  const bannerClasses = {
    emerald: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    amber: 'border-amber-200 bg-amber-50 text-amber-900',
    rose: 'border-rose-200 bg-rose-50 text-rose-900',
    slate: 'border-slate-200 bg-slate-50 text-slate-800',
  } as const;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="eyebrow">Billing</div>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">Plans and payments</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage your plan, trial, invoices, and payment method. Taxes, if applicable, are calculated at checkout.
          </p>
        </div>
        <button className="btn-secondary" onClick={() => void load()} disabled={busy === 'refreshing'}>
          {busy === 'refreshing' ? 'Refreshing…' : 'Refresh status'}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {banner && (
        <div className={`rounded-xl border px-4 py-3 text-sm ${bannerClasses[banner.tone]}`}>
          <strong className="font-semibold">{banner.title}</strong> {banner.body}
        </div>
      )}

      {!status.billingConfigured && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
          Payments are not configured for this workspace yet. Your current data and plans are unaffected.
        </div>
      )}

      {!status.canManageBilling && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
          Only the workspace owner can change billing. You can view your current plan below.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card p-6">
          <h2 className="text-sm font-semibold text-slate-500">Current plan</h2>
          <div className="mt-2 flex items-center gap-2">
            <span className="text-xl font-bold text-slate-900">
              {status.lifetimePro ? 'Lifetime Pro' : `${PLAN_LABEL[status.plan]}`}
            </span>
            <span
              className={`badge ${
                active
                  ? 'badge-emerald'
                  : status.status === 'past_due'
                    ? 'badge-amber'
                    : 'badge-neutral'
            }`}
            >
              {status.status === 'trial' ? 'Trial' : status.status.replace('_', ' ')}
            </span>
          </div>

          <dl className="mt-4 space-y-2 text-sm text-slate-700">
            {status.status === 'trial' && status.trialEndsAt && (
              <div className="flex justify-between gap-3">
                <dt>Trial ends</dt>
                <dd className="font-medium text-slate-900">{formatDate(status.trialEndsAt)}</dd>
              </div>
            )}
            {renewal && (
              <div className="flex justify-between gap-3">
                <dt>Next renewal</dt>
                <dd className="font-medium text-slate-900">{renewal}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <dt>Products</dt>
              <dd className="font-medium text-slate-900">
                {status.limits.products.max === null
                  ? `${status.limits.products.used} (unlimited)`
                  : `${status.limits.products.used} of ${status.limits.products.max}`}
              </dd>
            </div>
          </dl>

          <div className="mt-5 flex flex-col gap-2">
            {status.hasCustomer && status.canManageBilling && (
              <button
                className="btn-secondary w-full"
                onClick={() => void openPortal()}
                disabled={busy === 'portal'}
              >
                {busy === 'portal' ? 'Opening…' : 'Manage billing'}
              </button>
            )}
            <button className="btn-secondary w-full" onClick={() => void load()} disabled={busy === 'refreshing'}>
              {busy === 'refreshing' ? 'Refreshing…' : 'Refresh'}
            </button>
          </div>
        </section>

        <section className="card relative flex flex-col p-6">
          <h2 className="text-lg font-semibold text-slate-900">Pro</h2>
          <p className="mt-1 text-sm text-slate-600">Unlimited products and users, supplier tracking, and dashboard KPIs.</p>
          <div className="mt-4 flex items-end gap-1">
            <span className="text-3xl font-extrabold text-slate-900">$39</span>
            <span className="pb-1 text-sm text-slate-500">/month</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">or $390 billed annually (2 months free)</p>
          <ul className="mt-4 flex-1 space-y-2 text-sm text-slate-700">
            <li>Unlimited products and users</li>
            <li>Supplier lead times and CSV import/export</li>
            <li>Dashboard KPIs and low-stock alerts</li>
          </ul>
          <div className="mt-5 space-y-2">
            {paid && active ? (
              <button
                className="btn-secondary w-full"
                onClick={() => void openPortal()}
                disabled={busy === 'portal' || !status.hasCustomer}
              >
                Manage subscription
              </button>
            ) : (
              <>
                <button
                  className="btn-primary w-full"
                  onClick={() => void startCheckout('pro', 'monthly')}
                  disabled={busy.startsWith('checkout:pro:monthly')}
                >
                  {busy.startsWith('checkout:pro:monthly') ? 'Opening…' : 'Start Pro monthly'}
                </button>
                <button
                  className="btn-secondary w-full"
                  onClick={() => void startCheckout('pro', 'annual')}
                  disabled={busy.startsWith('checkout:pro:annual')}
                >
                  {busy.startsWith('checkout:pro:annual') ? 'Opening…' : 'Go annual (save 2 months)'}
                </button>
              </>
            )}
          </div>
        </section>

        <section className="card relative flex flex-col p-6">
          <h2 className="text-lg font-semibold text-slate-900">Lifetime Pro</h2>
          <p className="mt-1 text-sm text-slate-600">One payment, Pro features for your workspace.</p>
          <div className="mt-4 flex items-end gap-1">
            <span className="text-3xl font-extrabold text-slate-900">$299</span>
            <span className="pb-1 text-sm text-slate-500">one-time</span>
          </div>
          <ul className="mt-4 flex-1 space-y-2 text-sm text-slate-700">
            <li>Everything in Pro</li>
            <li>No recurring charges</li>
            <li>Perpetual access for this workspace</li>
          </ul>
          <button
            className={`mt-5 w-full ${status.lifetimePro ? 'btn-secondary' : 'btn-primary'}`}
            onClick={() => void startCheckout('lifetime')}
            disabled={status.lifetimePro || busy.startsWith('checkout:lifetime')}
          >
            {status.lifetimePro ? 'Lifetime Pro active' : busy.startsWith('checkout:lifetime') ? 'Opening…' : 'Buy Lifetime Pro'}
          </button>
          {!status.canManageBilling && (
            <p className="mt-2 text-xs text-slate-500">Ask your workspace owner to purchase.</p>
          )}
        </section>
      </div>

      <section className="card p-6">
        <h2 className="text-lg font-semibold text-slate-900">Enterprise</h2>
        <p className="mt-1 text-sm text-slate-600">
          For multi-site and high-volume operations. Enterprise is sold by contact, with onboarding and support.
        </p>
        <a className="btn-secondary mt-4 inline-flex" href="mailto:sales@stockpulse.example?subject=StockPulse%20Enterprise">
          Contact sales
        </a>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
          <strong className="text-slate-900">Free trial</strong>
          <p className="mt-1">14 days on Pro, with no card required until you choose a plan.</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
          <strong className="text-slate-900">Cancel anytime</strong>
          <p className="mt-1">Use the billing portal to cancel or update your payment method.</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
          <strong className="text-slate-900">Invoices</strong>
          <p className="mt-1">Receipts and invoices are available in the Stripe billing portal.</p>
        </div>
      </section>
    </div>
  );
}
import { useEffect } from 'react';
import { Link } from 'react-router-dom';

const schema = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'StockPulse',
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'Web',
  description:
    'Multi-tenant inventory, supplier, and order management for product companies. Track stock, suppliers, and low-stock alerts in one workspace.',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  featureList: [
    'Multi-tenant organizations and role-based access',
    'Real-time stock movements and reorder points',
    'Supplier lead-time tracking',
    'CSV import/export',
    'Low-stock alerts and dashboard KPIs',
  ],
};

export function Landing() {
  useEffect(() => {
    document.title = 'StockPulse — Inventory, Suppliers & Orders for Product Companies';
  }, []);

  return (
    <div className="min-h-screen bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />

      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-700 text-sm font-black text-white">SP</span>
            <span className="text-base font-bold tracking-tight">StockPulse</span>
          </Link>
          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a href="#features" className="hover:text-slate-900">Features</a>
            <a href="#how" className="hover:text-slate-900">How it works</a>
            <Link to="/pricing" className="hover:text-slate-900">Pricing</Link>
            <Link to="/login" className="hover:text-slate-900">Sign in</Link>
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/login" className="btn-secondary hidden sm:inline-flex">Sign in</Link>
            <Link to="/signup" className="btn-primary">Start free</Link>
          </div>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute -left-32 top-24 h-96 w-96 rounded-full bg-brand-100/50 blur-3xl" />
          <div className="pointer-events-none absolute right-0 top-10 h-96 w-96 rounded-full bg-sky-100/50 blur-3xl" />
          <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
            <div className="grid items-center gap-12 lg:grid-cols-2">
              <div>
                <span className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800 ring-1 ring-inset ring-brand-100">
                  <span className="h-1.5 w-1.5 rounded-full bg-brand-600" />
                  Multi-tenant inventory for product companies
                </span>
                <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
                  Know what you have.
                  <span className="text-brand-700"> What you need.</span>
                  What&apos;s next.
                </h1>
                <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">
                  StockPulse gives retailers, e-commerce sellers, wholesalers, and manufacturers one calm workspace for live stock,
                  supplier lead times, and low-stock alerts — so dead stock and stockouts stop being surprises.
                </p>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <Link to="/signup" className="btn-primary px-5 py-3 text-base">Start free — no card needed</Link>
                  <Link to="/pricing" className="btn-secondary px-5 py-3 text-base">See pricing</Link>
                </div>
                <p className="mt-4 text-sm text-slate-500">Free for up to 3 products and 2 users. Upgrade when you grow.</p>

                <div className="mt-10 grid grid-cols-3 gap-4 border-t border-slate-200 pt-6">
                  {[
                    ['Live stock', 'Movements update stock instantly'],
                    ['Supplier tracking', 'Lead times on every SKU'],
                    ['Low-stock alerts', 'Know before you run out'],
                  ].map(([title, body]) => (
                    <div key={title}>
                      <div className="text-sm font-semibold text-slate-900">{title}</div>
                      <div className="mt-1 text-xs leading-5 text-slate-500">{body}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="relative">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">Inventory snapshot</div>
                      <div className="mt-1 text-2xl font-bold text-slate-900">Northwind Retail</div>
                    </div>
                    <span className="badge badge-emerald">All systems normal</span>
                  </div>
                  <div className="mt-5 grid grid-cols-2 gap-3">
                    {[
                      ['10', 'Active SKUs'],
                      ['3', 'Low-stock alerts'],
                      ['$19,399', 'Inventory value'],
                      ['5', 'Suppliers'],
                    ].map(([value, label]) => (
                      <div key={label} className="rounded-xl bg-slate-50 p-4">
                        <div className="text-xl font-bold text-slate-900">{value}</div>
                        <div className="text-xs text-slate-500">{label}</div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-5 rounded-xl bg-brand-50 p-4">
                    <div className="text-sm font-semibold text-brand-900">Low-stock action needed</div>
                    <div className="mt-2 space-y-2">
                      {[
                        ['NIT-004', 'Hoodie Grey', '8 / 20'],
                        ['NIT-006', 'Beanie Navy', '15 / 25'],
                        ['NIT-010', 'Leather Wallet', '12 / 15'],
                      ].map(([sku, name, stock]) => (
                        <div key={sku} className="flex items-center justify-between text-sm">
                          <span className="text-slate-700"><span className="font-semibold">{sku}</span> {name}</span>
                          <span className="badge badge-rose">{stock}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="absolute -right-4 -top-4 hidden rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 shadow-soft md:block">
                  ✔ Stock reconciled
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-slate-200 bg-slate-50/60">
          <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-3 text-sm font-semibold text-slate-500">
              Built for retail, e-commerce, wholesale, and manufacturing teams
              <span className="text-slate-300">|</span>
              <span>Northwind</span>
              <span>BlueCart</span>
              <span>Field &amp; Forest</span>
              <span>Meridian Goods</span>
            </div>
          </div>
        </section>

        <section id="features" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <div className="eyebrow">Everything in one place</div>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Stop chasing spreadsheets. Start making inventory decisions.
            </h2>
            <p className="mt-4 text-slate-600">
              StockPulse connects the catalog, the warehouse, and the supplier network so the same numbers drive your orders, purchasing, and forecasting.
            </p>
          </div>
          <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[
              ['Live stock movements', 'Every stock-in, stock-out, and adjustment is recorded with a note, actor, and timestamp. Stock on hand is never a manual guess.'],
              ['Supplier lead-time tracking', 'Attach a supplier to every SKU and use lead times to plan reorders before the shelf goes empty.'],
              ['Low-stock alerts', 'Dashboard badges and a dedicated low-stock view highlight the items that need attention today.'],
              ['CSV import/export', 'Move catalog and supplier data in and out with a predictable schema. Bulk import updates SKUs without touching stock.'],
              ['Role-based access', 'Owners control configuration and stock adjustments. Staff get a clean, focused view of what they need.'],
              ['Multi-tenant by design', 'Every row carries an organization id and every query is scoped. Demo companies stay strictly separated.'],
            ].map(([title, body]) => (
              <div key={title} className="card p-6">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-700">◆</div>
                <h3 className="mt-4 text-base font-semibold text-slate-900">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{body}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="how" className="bg-slate-900 py-20 text-white">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <div className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-300">How it works</div>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">From signup to a stocked shelf in three steps.</h2>
            </div>
            <div className="mt-12 grid gap-6 md:grid-cols-3">
              {[
                ['01', 'Create your workspace', 'Sign up with your company name. You get an owner account and a clean, isolated organization.'],
                ['02', 'Add products and suppliers', 'Create SKUs, attach suppliers, set cost/selling prices and reorder points. Import a CSV if you already have one.'],
                ['03', 'Adjust stock, watch alerts', 'Use quick stock-in/out or adjustments. The dashboard surfaces low stock and movement trends as they happen.'],
              ].map(([step, title, body]) => (
                <div key={step} className="rounded-2xl border border-white/10 bg-white/5 p-6">
                  <div className="text-sm font-bold text-brand-300">{step}</div>
                  <h3 className="mt-3 text-lg font-semibold">{title}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-300">{body}</p>
                </div>
              ))}
            </div>
            <div className="mt-10">
              <Link to="/signup" className="btn-primary px-5 py-3 text-base">Create your workspace</Link>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 to-brand-900 px-6 py-12 text-white sm:px-12">
            <div className="grid items-center gap-8 lg:grid-cols-2">
              <div>
                <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Keep the shelf stocked and the supplier data current.</h2>
                <p className="mt-4 text-brand-100">Start free, add your first SKUs, and see low-stock alerts in minutes. No credit card required.</p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row lg:justify-end">
                <Link to="/signup" className="btn bg-white px-5 py-3 text-base font-semibold text-brand-800 hover:bg-brand-50">Start free</Link>
                <Link to="/pricing" className="btn border border-white/30 px-5 py-3 text-base text-white hover:bg-white/10">Compare plans</Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-10 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div>© 2026 StockPulse. Built for product companies.</div>
          <div className="flex gap-4">
            <Link to="/pricing" className="hover:text-slate-900">Pricing</Link>
            <Link to="/login" className="hover:text-slate-900">Sign in</Link>
            <a href="#features" className="hover:text-slate-900">Features</a>
          </div>
        </div>
      </footer>
    </div>
  );
}

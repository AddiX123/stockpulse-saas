import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useState } from 'react';

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: '▦' },
  { to: '/products', label: 'Products', icon: '▤' },
  { to: '/suppliers', label: 'Suppliers', icon: '✉' },
  { to: '/billing', label: 'Billing', icon: '◆' },
];

function planLabel(tier: string) {
  return tier.charAt(0).toUpperCase() + tier.slice(1);
}

export function AppLayout() {
  const { user, organization, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  return (
    <div className="min-h-screen bg-slate-50">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-700 text-sm font-black text-white">
            SP
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-900">StockPulse</div>
            <div className="text-xs text-slate-500">Inventory & supply</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/dashboard'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  isActive ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-slate-50'
                }`
              }
            >
              <span className="w-4 text-center text-xs opacity-70">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-slate-200 p-3">
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="text-xs font-medium text-slate-500">Workspace</div>
            <div className="mt-1 truncate text-sm font-semibold text-slate-900">{organization?.name}</div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="badge-brand">{planLabel(organization?.planTier ?? 'free')}</span>
              <button
                onClick={() => logout()}
                className="text-xs font-semibold text-slate-500 hover:text-rose-600"
                title="Log out"
              >
                Log out
              </button>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-3 px-1">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-brand-100 text-xs font-bold text-brand-800">
              {user?.name.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-slate-900">{user?.name}</div>
              <div className="truncate text-xs text-slate-500">{user?.email}</div>
            </div>
          </div>
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-white p-4 shadow-soft">
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold">StockPulse</div>
              <button onClick={() => setMobileOpen(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
                ✕
              </button>
            </div>
            <nav className="mt-4 space-y-1">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/dashboard'}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `block rounded-xl px-3 py-2.5 text-sm font-medium ${
                      isActive ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-slate-50'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
            <div className="mt-6 rounded-xl bg-slate-50 p-3 text-sm">
              <div className="font-semibold">{organization?.name}</div>
              <div className="text-xs text-slate-500">{planLabel(organization?.planTier ?? 'free')} plan</div>
            </div>
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3">
            <button
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              ☰
            </button>
            <div className="text-sm font-medium text-slate-500">{location.pathname}</div>
          </div>
          <div className="flex items-center gap-3">
            <span className="badge badge-neutral hidden sm:inline-flex">{user?.role === 'owner' ? 'Owner' : 'Staff'}</span>
            <span className="hidden text-sm text-slate-500 sm:block">{organization?.name}</span>
          </div>
        </header>

        <main className="p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, money } from '../api/client';
import type { BillingStatus, DashboardSummary, LowStockItem, Product } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { StockChart } from '../components/StockChart';
import { StockModal } from '../components/StockModal';
import { ProductModal } from '../components/ProductModal';
import { LowStockBadge } from '../components/LowStockBadge';

type StockType = 'IN' | 'OUT' | 'ADJUSTMENT';

export function Dashboard() {
  const { user, organization } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [lowStock, setLowStock] = useState<LowStockItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [productModal, setProductModal] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [stockOpen, setStockOpen] = useState(false);
  const [stockProduct, setStockProduct] = useState<string | undefined>();
  const [stockType, setStockType] = useState<StockType>('IN');
  const [billing, setBilling] = useState<BillingStatus | null>(null);

  useEffect(() => {
    api.billing
      .status()
      .then(setBilling)
      .catch(() => setBilling(null));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [summaryData, productsData, low] = await Promise.all([
        api.dashboard.summary(),
        api.products.list({ limit: 100 }),
        api.dashboard.lowStock(),
      ]);
      setSummary(summaryData);
      setProducts(productsData.items);
      setLowStock(low);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const owner = user?.role === 'owner';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600">
            {organization?.name} · {organization?.planTier} plan · last 14 days of movement
          </p>
        </div>
        {owner ? (
          <button className="btn-primary" onClick={() => { setEditing(null); setProductModal(true); }}>
            + Add SKU
          </button>
        ) : (
          <span className="badge badge-amber self-start sm:self-auto">Staff read-only view</span>
        )}
      </div>

      {!owner && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Staff can view inventory and alerts. Stock adjustments and product changes require an owner.
        </div>
      )}

      {billing && (billing.status === 'past_due' || billing.status === 'canceled' || billing.status === 'unpaid' || billing.status === 'incomplete') && (
        <div className="flex flex-col gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between">
          <span>
            <strong className="font-semibold">Your plan is not active.</strong>{' '}
            Update your payment method to keep editing products and stock.
          </span>
          <Link to="/billing" className="font-semibold underline">
            Manage billing
          </Link>
        </div>
      )}

      {billing?.status === 'trial' &&
        billing.trialEndsAt !== null &&
        Math.max(0, Math.ceil((new Date(billing.trialEndsAt).getTime() - Date.now()) / 86_400_000)) <= 7 && (
          <div className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
            <span>
              <strong className="font-semibold">Your Pro trial is ending soon.</strong>{' '}
              Add a payment method to keep unlimited products.
            </span>
            <Link to="/billing" className="font-semibold underline">
              Choose a plan
            </Link>
          </div>
        )}

      {billing?.plan === 'free' && summary && billing.limits.products.max !== null &&
        summary.totalProducts >= billing.limits.products.max && (
          <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 sm:flex-row sm:items-center sm:justify-between">
            <span>
              <strong className="font-semibold">Free plan limit reached.</strong> You are using{' '}
              {summary.totalProducts} of {billing.limits.products.max} products.
            </span>
            <Link to="/billing" className="font-semibold text-brand-700 underline">
              Upgrade
            </Link>
          </div>
        )}

      {!loading && summary?.totalProducts === 0 && (
        <div className="card p-5">
          <h2 className="text-base font-semibold text-slate-900">Get started in 3 steps</h2>
          <ol className="mt-2 grid gap-2 text-sm text-slate-700 sm:grid-cols-3">
            <li>1. <Link to="/products" className="font-medium text-brand-700 underline">Add your first product</Link></li>
            <li>2. <Link to="/suppliers" className="font-medium text-brand-700 underline">Add a supplier</Link></li>
            <li>3. Record a stock-in from the quick action above.</li>
          </ol>
        </div>
      )}

      {error && <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

      {loading && !summary ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="h-28 animate-pulse rounded-2xl bg-slate-200/70" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Active SKUs', summary?.totalProducts ?? 0, 'Products in the catalog'],
              ['Low stock', summary?.lowStockCount ?? 0, 'At or below reorder point'],
              ['Inventory value', money(summary?.inventoryValue ?? 0), 'At selling price'],
              ['Movements today', summary?.todayMovements ?? 0, 'Stock-in and out entries'],
            ].map(([label, value, note]) => (
              <div key={String(label)} className="card p-5">
                <div className="text-sm font-medium text-slate-500">{label}</div>
                <div className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">{String(value)}</div>
                <div className="mt-1 text-xs text-slate-500">{note}</div>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="card p-5 lg:col-span-2">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Stock movement trend</h2>
                  <p className="text-sm text-slate-500">Net quantity movement over the last 14 days.</p>
                </div>
                <span className="badge badge-neutral">14 days</span>
              </div>
              <div className="mt-4">
                <StockChart data={summary?.trend ?? []} />
              </div>
            </div>

            <div className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Low-stock alerts</h2>
                  <p className="text-sm text-slate-500">Items at or below reorder point.</p>
                </div>
                <span className={`badge ${lowStock.length > 0 ? 'badge-rose' : 'badge-emerald'}`}>{lowStock.length}</span>
              </div>
              <div className="mt-4 space-y-3">
                {lowStock.length === 0 && <p className="text-sm text-slate-500">You're all caught up.</p>}
                {lowStock.map((item) => (
                  <div key={item.id} className="rounded-xl bg-slate-50 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-slate-900">{item.sku}</div>
                        <div className="text-xs text-slate-600">{item.name}</div>
                      </div>
                      <span className="badge badge-rose">{item.currentStock} / {item.reorderPoint}</span>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                      <span>Order ~{item.suggestedOrderQuantity}</span>
                      <button
                        className="font-semibold text-brand-700 hover:underline"
                        onClick={() => { setStockProduct(item.id); setStockType('IN'); setStockOpen(true); }}
                      >
                        Adjust
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <Link to="/products?lowStock=true" className="mt-4 block text-center text-sm font-semibold text-brand-700 hover:underline">
                View all products
              </Link>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Recent catalog</h2>
                <p className="text-sm text-slate-500">Quick actions for owners.</p>
              </div>
              <Link to="/products" className="text-sm font-semibold text-brand-700 hover:underline">Manage products</Link>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="table-th">SKU</th>
                    <th className="table-th">Name</th>
                    <th className="table-th">Stock</th>
                    <th className="table-th">Status</th>
                    <th className="table-th">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {products.slice(0, 5).map((product) => (
                    <tr key={product.id}>
                      <td className="table-td font-medium text-slate-900">{product.sku}</td>
                      <td className="table-td">{product.name}</td>
                      <td className="table-td">{product.currentStock}</td>
                      <td className="table-td"><LowStockBadge currentStock={product.currentStock} reorderPoint={product.reorderPoint} /></td>
                      <td className="table-td">
                        <div className="flex gap-2">
                          {owner && (
                            <>
                              <button
                                className="btn-secondary px-3 py-1.5 text-xs"
                                onClick={() => { setStockProduct(product.id); setStockType('IN'); setStockOpen(true); }}
                              >
                                Stock in
                              </button>
                              <button
                                className="btn-secondary px-3 py-1.5 text-xs"
                                onClick={() => { setStockProduct(product.id); setStockType('OUT'); setStockOpen(true); }}
                              >
                                Stock out
                              </button>
                              <button
                                className="btn-ghost px-3 py-1.5 text-xs"
                                onClick={() => { setEditing(product); setProductModal(true); }}
                              >
                                Edit
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {products.length === 0 && (
                    <tr>
                      <td className="table-td text-center text-slate-500" colSpan={5}>No products yet. Add your first SKU.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <StockModal
        open={stockOpen}
        onClose={() => setStockOpen(false)}
        onDone={() => void load()}
        products={products}
        initialProductId={stockProduct}
        initialType={stockType}
      />
      <ProductModal
        open={productModal}
        onClose={() => setProductModal(false)}
        onSaved={() => void load()}
        product={editing}
      />
    </div>
  );
}

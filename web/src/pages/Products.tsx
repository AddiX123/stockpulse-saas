import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import type { ImportResult, Product } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { LowStockBadge } from '../components/LowStockBadge';
import { ProductModal } from '../components/ProductModal';
import { StockModal } from '../components/StockModal';

type StockType = 'IN' | 'OUT' | 'ADJUSTMENT';

export function Products() {
  const { user } = useAuth();
  const owner = user?.role === 'owner';
  const [items, setItems] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [importing, setImporting] = useState(false);
  const [productModal, setProductModal] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [stockOpen, setStockOpen] = useState(false);
  const [stockProduct, setStockProduct] = useState<string | undefined>();
  const [stockType, setStockType] = useState<StockType>('IN');

  const filteredCount = useMemo(() => items.length, [items]);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(searchInput.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.products.list({
        search: query || undefined,
        lowStock: lowStockOnly || undefined,
        includeInactive,
        limit: 200,
      });
      setItems(data.items);
      setTotal(data.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load products.');
    } finally {
      setLoading(false);
    }
  }, [query, lowStockOnly, includeInactive]);

  useEffect(() => {
    void load();
  }, [load]);

  async function exportCsv() {
    try {
      const response = await fetch(api.products.exportCsv(), { credentials: 'include' });
      if (!response.ok) throw new Error('Export failed.');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'stockpulse-products.csv';
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not export CSV.');
    }
  }

  async function importFile(file: File) {
    setImporting(true);
    setMessage('');
    setError('');
    try {
      const csv = await file.text();
      const result: ImportResult = await api.products.importCsv(csv);
      setMessage(`Imported ${result.inserted} new and ${result.updated} updated products.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not import CSV.');
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Products</h1>
          <p className="mt-1 text-sm text-slate-600">{total} SKUs · catalog, pricing, and stock at a glance</p>
        </div>
        {owner ? (
          <button className="btn-primary" onClick={() => { setEditing(null); setProductModal(true); }}>
            + Add SKU
          </button>
        ) : (
          <span className="badge badge-amber">Staff read-only</span>
        )}
      </div>

      {error && <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}
      {message && <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</div>}

      <div className="card p-4">
        <div className="grid gap-3 lg:grid-cols-[1fr_auto_auto_auto] lg:items-center">
          <div>
            <label className="sr-only" htmlFor="product-search">Search products</label>
            <input
              id="product-search"
              className="input"
              placeholder="Search SKU or name"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={lowStockOnly} onChange={(event) => setLowStockOnly(event.target.checked)} className="h-4 w-4 rounded border-slate-300 text-brand-600" />
            Low stock only
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={includeInactive} onChange={(event) => setIncludeInactive(event.target.checked)} className="h-4 w-4 rounded border-slate-300 text-brand-600" />
            Include inactive
          </label>
          <div className="flex gap-2">
            <button className="btn-secondary" onClick={exportCsv}>Export CSV</button>
            <label className="btn-secondary cursor-pointer">
              {importing ? 'Importing…' : 'Import CSV'}
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void importFile(file);
                  event.target.value = '';
                }}
              />
            </label>
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="table-th">SKU</th>
                <th className="table-th">Name</th>
                <th className="table-th">Supplier</th>
                <th className="table-th">Cost</th>
                <th className="table-th">Price</th>
                <th className="table-th">Stock</th>
                <th className="table-th">Status</th>
                <th className="table-th">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {items.map((product) => (
                <tr key={product.id}>
                  <td className="table-td font-medium text-slate-900">{product.sku}</td>
                  <td className="table-td">{product.name}</td>
                  <td className="table-td text-slate-600">{product.supplierName ?? '—'}</td>
                  <td className="table-td">${Number(product.costPrice).toFixed(2)}</td>
                  <td className="table-td">${Number(product.sellingPrice).toFixed(2)}</td>
                  <td className="table-td">{product.currentStock}</td>
                  <td className="table-td"><LowStockBadge currentStock={product.currentStock} reorderPoint={product.reorderPoint} /></td>
                  <td className="table-td">
                    <div className="flex flex-wrap gap-2">
                      {owner && (
                        <>
                          <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => { setStockProduct(product.id); setStockType('IN'); setStockOpen(true); }}>
                            In
                          </button>
                          <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => { setStockProduct(product.id); setStockType('OUT'); setStockOpen(true); }}>
                            Out
                          </button>
                          <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => { setEditing(product); setProductModal(true); }}>
                            Edit
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr>
                  <td className="table-td text-center text-slate-500" colSpan={8}>
                    {loading ? 'Loading products…' : 'No products match this filter.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <StockModal
        open={stockOpen}
        onClose={() => setStockOpen(false)}
        onDone={() => void load()}
        products={items}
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

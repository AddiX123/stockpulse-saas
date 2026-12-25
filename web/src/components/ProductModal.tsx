import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { Product, ProductPatch, ProductInput, Supplier } from '../api/types';
import { Modal } from './Modal';

export function ProductModal({
  open,
  onClose,
  onSaved,
  product,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  product?: Product | null;
}) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [form, setForm] = useState({
    sku: '',
    name: '',
    costPrice: '',
    sellingPrice: '',
    reorderPoint: '0',
    supplierId: '',
    active: true,
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setSubmitting(false);
    if (product) {
      setForm({
        sku: product.sku,
        name: product.name,
        costPrice: product.costPrice,
        sellingPrice: product.sellingPrice,
        reorderPoint: String(product.reorderPoint),
        supplierId: product.supplierId ?? '',
        active: product.active,
      });
    } else {
      setForm({ sku: '', name: '', costPrice: '', sellingPrice: '', reorderPoint: '0', supplierId: '', active: true });
    }
  }, [open, product]);

  useEffect(() => {
    if (!open) return;
    api.suppliers.list({ limit: 100 }).then((response) => setSuppliers(response.items)).catch(() => setSuppliers([]));
  }, [open]);

  function update(field: keyof typeof form, value: string | boolean) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        sku: form.sku.trim(),
        name: form.name.trim(),
        costPrice: form.costPrice,
        sellingPrice: form.sellingPrice,
        reorderPoint: Number(form.reorderPoint),
        supplierId: form.supplierId || null,
        active: form.active,
      };

      if (product) {
        const patch: ProductPatch = {
          sku: form.sku.trim(),
          name: form.name.trim(),
          costPrice: form.costPrice,
          sellingPrice: form.sellingPrice,
          reorderPoint: Number(form.reorderPoint),
          supplierId: form.supplierId || null,
          active: form.active,
        };
        await api.products.update(product.id, patch);
      } else {
        await api.products.create(payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save product.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={product ? 'Edit product' : 'Add a product'}>
      <form className="space-y-4" onSubmit={submit}>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="product-sku">SKU</label>
            <input id="product-sku" className="input" value={form.sku} onChange={(e) => update('sku', e.target.value)} required />
          </div>
          <div>
            <label className="label" htmlFor="product-name">Name</label>
            <input id="product-name" className="input" value={form.name} onChange={(e) => update('name', e.target.value)} required />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="product-cost">Cost price</label>
            <input id="product-cost" className="input" inputMode="decimal" value={form.costPrice} onChange={(e) => update('costPrice', e.target.value)} required />
          </div>
          <div>
            <label className="label" htmlFor="product-price">Selling price</label>
            <input id="product-price" className="input" inputMode="decimal" value={form.sellingPrice} onChange={(e) => update('sellingPrice', e.target.value)} required />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="product-reorder">Reorder point</label>
            <input id="product-reorder" className="input" type="number" min="0" value={form.reorderPoint} onChange={(e) => update('reorderPoint', e.target.value)} required />
          </div>
          <div>
            <label className="label" htmlFor="product-supplier">Supplier</label>
            <select id="product-supplier" className="input" value={form.supplierId} onChange={(e) => update('supplierId', e.target.value)}>
              <option value="">No supplier</option>
              {suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>{supplier.name}</option>
              ))}
            </select>
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={form.active}
            onChange={(e) => update('active', e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
          />
          Active
        </label>

        {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? 'Saving…' : product ? 'Save changes' : 'Create product'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { Product } from '../api/types';
import { Modal } from './Modal';

export function StockModal({
  open,
  onClose,
  onDone,
  products,
  initialProductId,
  initialType = 'IN',
}: {
  open: boolean;
  onClose: () => void;
  onDone: () => void;
  products: Product[];
  initialProductId?: string;
  initialType?: 'IN' | 'OUT' | 'ADJUSTMENT';
}) {
  const [productId, setProductId] = useState(initialProductId ?? products[0]?.id ?? '');
  const [type, setType] = useState<'IN' | 'OUT' | 'ADJUSTMENT'>('IN');
  const [quantity, setQuantity] = useState('1');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setProductId(initialProductId ?? products[0]?.id ?? '');
    setType(initialType);
    setQuantity('1');
    setNote('');
    setError('');
  }, [open, initialProductId, initialType, products]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    const parsed = Number(quantity);
    if (!productId) return setError('Select a product.');
    if (!Number.isFinite(parsed) || parsed <= 0) return setError('Quantity must be greater than zero.');
    if (type === 'ADJUSTMENT' && parsed === 0) return setError('Adjustment quantity cannot be zero.');

    setSubmitting(true);
    try {
      await api.products.stock(productId, {
        type,
        quantity: parsed,
        note: note.trim() || undefined,
      });
      onDone();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not adjust stock.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Quick stock adjustment">
      <form className="space-y-4" onSubmit={submit}>
        <div>
          <label className="label" htmlFor="stock-product">Product</label>
          <select
            id="stock-product"
            className="input"
            value={productId}
            onChange={(event) => setProductId(event.target.value)}
          >
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.sku} — {product.name} ({product.currentStock} on hand)
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="label" htmlFor="stock-type">Movement type</label>
          <select
            id="stock-type"
            className="input"
            value={type}
            onChange={(event) => setType(event.target.value as 'IN' | 'OUT' | 'ADJUSTMENT')}
          >
            <option value="IN">Stock in (received)</option>
            <option value="OUT">Stock out (sale/use)</option>
            <option value="ADJUSTMENT">Adjustment (signed)</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="stock-qty">Quantity</label>
            <input
              id="stock-qty"
              className="input"
              inputMode="numeric"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="stock-note">Note (optional)</label>
            <input
              id="stock-note"
              className="input"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="e.g. Tuesday delivery"
            />
          </div>
        </div>

        {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? 'Saving…' : 'Apply stock change'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

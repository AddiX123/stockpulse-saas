import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { Supplier, SupplierPatch, SupplierInput } from '../api/types';
import { Modal } from './Modal';

export function SupplierModal({
  open,
  onClose,
  onSaved,
  supplier,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  supplier?: Supplier | null;
}) {
  const [form, setForm] = useState({ name: '', contactEmail: '', leadTimeDays: '7', active: true });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setSubmitting(false);
    setForm(
      supplier
        ? {
            name: supplier.name,
            contactEmail: supplier.contactEmail ?? '',
            leadTimeDays: String(supplier.leadTimeDays),
            active: supplier.active,
          }
        : { name: '', contactEmail: '', leadTimeDays: '7', active: true },
    );
  }, [open, supplier]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        contactEmail: form.contactEmail.trim() || null,
        leadTimeDays: Number(form.leadTimeDays),
        active: form.active,
      };

      if (supplier) {
        const patch: SupplierPatch = {
          name: form.name.trim(),
          contactEmail: form.contactEmail.trim() || null,
          leadTimeDays: Number(form.leadTimeDays),
          active: form.active,
        };
        await api.suppliers.update(supplier.id, patch);
      } else {
        await api.suppliers.create(payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save supplier.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={supplier ? 'Edit supplier' : 'Add supplier'}>
      <form className="space-y-4" onSubmit={submit}>
        <div>
          <label className="label" htmlFor="supplier-name">Supplier name</label>
          <input id="supplier-name" className="input" value={form.name} onChange={(e) => setForm((c) => ({ ...c, name: e.target.value }))} required />
        </div>
        <div>
          <label className="label" htmlFor="supplier-email">Contact email</label>
          <input id="supplier-email" type="email" className="input" value={form.contactEmail} onChange={(e) => setForm((c) => ({ ...c, contactEmail: e.target.value }))} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="supplier-lead">Lead time (days)</label>
            <input id="supplier-lead" type="number" min="0" max="365" className="input" value={form.leadTimeDays} onChange={(e) => setForm((c) => ({ ...c, leadTimeDays: e.target.value }))} required />
          </div>
          <label className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm((c) => ({ ...c, active: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-brand-600"
            />
            Active
          </label>
        </div>

        {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? 'Saving…' : supplier ? 'Save changes' : 'Create supplier'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

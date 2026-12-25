import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { Supplier } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { SupplierModal } from '../components/SupplierModal';

export function Suppliers() {
  const { user } = useAuth();
  const owner = user?.role === 'owner';
  const [items, setItems] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.suppliers.list({ limit: 200 });
      setItems(data.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load suppliers.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  async function remove(supplier: Supplier) {
    if (!window.confirm(`Delete ${supplier.name}? Products using this supplier must be reassigned first.`)) return;
    try {
      await api.suppliers.remove(supplier.id);
      setMessage(`Deleted ${supplier.name}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete supplier.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Suppliers</h1>
          <p className="mt-1 text-sm text-slate-600">Track contacts, lead times, and active supplier relationships.</p>
        </div>
        {owner ? (
          <button className="btn-primary" onClick={() => { setEditing(null); setModalOpen(true); }}>
            + Add supplier
          </button>
        ) : (
          <span className="badge badge-amber">Staff read-only</span>
        )}
      </div>

      {error && <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}
      {message && <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</div>}

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="table-th">Supplier</th>
                <th className="table-th">Contact email</th>
                <th className="table-th">Lead time</th>
                <th className="table-th">Status</th>
                <th className="table-th">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {items.map((supplier) => (
                <tr key={supplier.id}>
                  <td className="table-td font-medium text-slate-900">{supplier.name}</td>
                  <td className="table-td text-slate-600">{supplier.contactEmail ?? '—'}</td>
                  <td className="table-td">{supplier.leadTimeDays} days</td>
                  <td className="table-td">
                    {supplier.active ? <span className="badge badge-emerald">Active</span> : <span className="badge badge-neutral">Inactive</span>}
                  </td>
                  <td className="table-td">
                    <div className="flex gap-2">
                      {owner && (
                        <>
                          <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => { setEditing(supplier); setModalOpen(true); }}>
                            Edit
                          </button>
                          <button className="btn-ghost px-3 py-1.5 text-xs text-rose-600" onClick={() => remove(supplier)}>
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr>
                  <td className="table-td text-center text-slate-500" colSpan={5}>No suppliers yet. Add your first supplier.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <SupplierModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={() => void load()}
        supplier={editing}
      />
    </div>
  );
}

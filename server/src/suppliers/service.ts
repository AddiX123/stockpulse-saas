import { z } from 'zod';
import { query } from '../db/pool.js';
import { HttpError } from '../http/errors.js';

export const supplierBaseSchema = z.object({
  name: z.string().trim().min(1).max(120),
  contactEmail: z.string().trim().toLowerCase().email().nullable().optional(),
  leadTimeDays: z.coerce.number().int().min(0).max(365).default(7),
  active: z.boolean().optional().default(true),
});

export const supplierInputSchema = supplierBaseSchema;
export const updateSupplierSchema = supplierBaseSchema.partial();

export type SupplierInput = z.input<typeof supplierInputSchema>;

export function mapSupplier(row: Record<string, any>) {
  return {
    id: row.id,
    name: row.name,
    contactEmail: row.contact_email ?? null,
    leadTimeDays: row.lead_time_days,
    active: row.active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listSuppliers(
  orgId: string,
  filters: { search?: string; active?: boolean; limit: number; offset: number },
) {
  const where: string[] = ['org_id = $1'];
  const params: unknown[] = [orgId];
  let idx = 2;

  if (filters.search) {
    where.push(`(name ilike $${idx} or contact_email ilike $${idx})`);
    params.push(`%${filters.search}%`);
    idx += 1;
  }

  if (filters.active !== undefined) {
    where.push(`active = $${idx}`);
    params.push(filters.active);
    idx += 1;
  }

  const whereSql = where.join(' and ');
  const [items, total] = await Promise.all([
    query<Record<string, any>>(
      `select * from suppliers where ${whereSql}
       order by name asc limit $${idx} offset $${idx + 1}`,
      [...params, filters.limit, filters.offset],
    ),
    query<{ count: string }>(
      `select count(*)::text as count from suppliers where ${whereSql}`,
      params,
    ),
  ]);

  return {
    items: items.rows.map(mapSupplier),
    total: Number(total.rows[0].count),
    limit: filters.limit,
    offset: filters.offset,
  };
}

export async function getSupplier(orgId: string, supplierId: string) {
  const result = await query<Record<string, any>>(
    'select * from suppliers where id = $1 and org_id = $2',
    [supplierId, orgId],
  );
  if (result.rowCount === 0) {
    throw new HttpError(404, 'supplier_not_found', 'Supplier not found');
  }
  return mapSupplier(result.rows[0]);
}

export async function createSupplier(orgId: string, input: SupplierInput) {
  try {
    const result = await query<Record<string, any>>(
      `insert into suppliers (org_id, name, contact_email, lead_time_days, active)
       values ($1, $2, $3, $4, $5)
       returning *`,
      [orgId, input.name, input.contactEmail ?? null, input.leadTimeDays, input.active ?? true],
    );
    return mapSupplier(result.rows[0]);
  } catch (err) {
    const e = err as { code?: string; constraint?: string };
    if (e.code === '23505' && e.constraint === 'suppliers_org_email_unique') {
      throw new HttpError(409, 'supplier_email_exists', 'That supplier email already exists in this organization');
    }
    throw err;
  }
}

export async function updateSupplier(orgId: string, supplierId: string, input: Partial<SupplierInput>) {
  const sets: string[] = [];
  const params: unknown[] = [];
  let idx = 1;

  const set = (column: string, value: unknown) => {
    sets.push(`${column} = $${idx}`);
    params.push(value);
    idx += 1;
  };

  if (input.name !== undefined) set('name', input.name);
  if (input.contactEmail !== undefined) set('contact_email', input.contactEmail);
  if (input.leadTimeDays !== undefined) set('lead_time_days', input.leadTimeDays);
  if (input.active !== undefined) set('active', input.active);

  if (sets.length === 0) return getSupplier(orgId, supplierId);

  params.push(supplierId, orgId);
  try {
    const result = await query<Record<string, any>>(
      `update suppliers set ${sets.join(', ')}, updated_at = now()
       where id = $${idx} and org_id = $${idx + 1}
       returning *`,
      params,
    );
    if (result.rowCount === 0) {
      throw new HttpError(404, 'supplier_not_found', 'Supplier not found');
    }
    return mapSupplier(result.rows[0]);
  } catch (err) {
    const e = err as { code?: string; constraint?: string };
    if (e.code === '23505' && e.constraint === 'suppliers_org_email_unique') {
      throw new HttpError(409, 'supplier_email_exists', 'That supplier email already exists in this organization');
    }
    throw err;
  }
}

export async function deleteSupplier(orgId: string, supplierId: string) {
  const inUse = await query<{ count: string }>(
    'select count(*)::text as count from products where supplier_id = $1 and org_id = $2',
    [supplierId, orgId],
  );
  if (Number(inUse.rows[0].count) > 0) {
    throw new HttpError(409, 'supplier_in_use', 'Deactivate or reassign products before deleting this supplier');
  }

  const result = await query(
    'delete from suppliers where id = $1 and org_id = $2',
    [supplierId, orgId],
  );
  if (result.rowCount === 0) {
    throw new HttpError(404, 'supplier_not_found', 'Supplier not found');
  }
}

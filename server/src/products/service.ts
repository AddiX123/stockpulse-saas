import { z } from 'zod';
import { query } from '../db/pool.js';
import { HttpError } from '../http/errors.js';

export const productBaseSchema = z.object({
  sku: z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9._-]+$/, 'SKU may contain letters, numbers, dot, underscore, or hyphen'),
  name: z.string().trim().min(1).max(200),
  costPrice: z.string().regex(/^\d+(\.\d{1,2})?$/, 'Must be a non-negative decimal with up to 2 places'),
  sellingPrice: z.string().regex(/^\d+(\.\d{1,2})?$/, 'Must be a non-negative decimal with up to 2 places'),
  reorderPoint: z.coerce.number().int().min(0).max(1_000_000),
  supplierId: z.string().uuid().nullable().optional(),
  active: z.boolean().optional(),
});

export const productInputSchema = productBaseSchema.extend({
  active: z.boolean().optional().default(true),
});

export const updateProductSchema = productBaseSchema.partial();

export type ProductInput = z.input<typeof productInputSchema>;

export function mapProduct(row: Record<string, any>) {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    supplierId: row.supplier_id ?? null,
    supplierName: row.supplier_name ?? null,
    costPrice: row.cost_price,
    sellingPrice: row.selling_price,
    currentStock: row.current_stock,
    reorderPoint: row.reorder_point,
    active: row.active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function assertSupplierInOrg(orgId: string, supplierId: string | null | undefined) {
  if (supplierId === undefined || supplierId === null) return;
  const result = await query<{ id: string }>(
    'select id from suppliers where id = $1 and org_id = $2',
    [supplierId, orgId],
  );
  if (result.rowCount === 0) {
    throw new HttpError(422, 'supplier_not_found', 'Supplier not found in this organization');
  }
}

import { assertProductLimit } from '../billing/entitlements.js';

export async function createProduct(orgId: string, input: ProductInput) {
  await assertProductLimit(orgId);
  await assertSupplierInOrg(orgId, input.supplierId);

  try {
    const result = await query<Record<string, any>>(
      `insert into products
         (org_id, sku, name, supplier_id, cost_price, selling_price, reorder_point, active)
       values ($1, $2, $3, $4, $5, $6, $7, $8)
       returning id, sku, name, supplier_id, cost_price, selling_price,
                 current_stock, reorder_point, active, created_at, updated_at`,
      [
        orgId,
        input.sku.toUpperCase(),
        input.name,
        input.supplierId ?? null,
        input.costPrice,
        input.sellingPrice,
        input.reorderPoint,
        input.active ?? true,
      ],
    );
    return mapProduct(result.rows[0]);
  } catch (err) {
    const e = err as { code?: string; constraint?: string };
    if (e.code === '23505' && e.constraint === 'products_org_id_sku_key') {
      throw new HttpError(409, 'sku_exists', `SKU ${input.sku} already exists in this organization`);
    }
    throw err;
  }
}

export async function listProducts(
  orgId: string,
  filters: {
    search?: string;
    lowStock?: boolean;
    includeInactive?: boolean;
    limit: number;
    offset: number;
  },
) {
  const where: string[] = ['p.org_id = $1'];
  const params: unknown[] = [orgId];
  let idx = 2;

  if (!filters.includeInactive) where.push('p.active = true');

  if (filters.search) {
    where.push(`(p.sku ilike $${idx} or p.name ilike $${idx})`);
    params.push(`%${filters.search}%`);
    idx += 1;
  }

  if (filters.lowStock !== undefined) {
    where.push(`(p.current_stock <= p.reorder_point) = $${idx}`);
    params.push(filters.lowStock);
    idx += 1;
  }

  const whereSql = where.join(' and ');
  const [items, total] = await Promise.all([
    query<Record<string, any>>(
      `select p.*, s.name as supplier_name
       from products p
       left join suppliers s on s.id = p.supplier_id
       where ${whereSql}
       order by p.name asc
       limit $${idx} offset $${idx + 1}`,
      [...params, filters.limit, filters.offset],
    ),
    query<{ count: string }>(
      `select count(*)::text as count from products p where ${whereSql}`,
      params,
    ),
  ]);

  return {
    items: items.rows.map(mapProduct),
    total: Number(total.rows[0].count),
    limit: filters.limit,
    offset: filters.offset,
  };
}

export async function getProduct(orgId: string, productId: string) {
  const result = await query<Record<string, any>>(
    `select p.*, s.name as supplier_name
     from products p
     left join suppliers s on s.id = p.supplier_id
     where p.id = $1 and p.org_id = $2`,
    [productId, orgId],
  );
  if (result.rowCount === 0) {
    throw new HttpError(404, 'product_not_found', 'Product not found');
  }
  return mapProduct(result.rows[0]);
}

export async function getProductDetail(orgId: string, productId: string) {
  const product = await getProduct(orgId, productId);
  const movements = await query<Record<string, any>>(
    `select id, type, quantity, unit_cost, note, reference_type, reference_id, created_by, created_at
     from stock_movements
     where org_id = $1 and product_id = $2
     order by created_at desc, id desc
     limit 50`,
    [orgId, productId],
  );
  return { product, movements: movements.rows };
}

export async function updateProduct(orgId: string, productId: string, input: Partial<ProductInput>) {
  if (input.supplierId !== undefined) {
    await assertSupplierInOrg(orgId, input.supplierId);
  }

  const sets: string[] = [];
  const params: unknown[] = [];
  let idx = 1;

  const set = (column: string, value: unknown) => {
    sets.push(`${column} = $${idx}`);
    params.push(value);
    idx += 1;
  };

  if (input.name !== undefined) set('name', input.name);
  if (input.sku !== undefined) set('sku', input.sku.toUpperCase());
  if (input.costPrice !== undefined) set('cost_price', input.costPrice);
  if (input.sellingPrice !== undefined) set('selling_price', input.sellingPrice);
  if (input.reorderPoint !== undefined) set('reorder_point', input.reorderPoint);
  if (input.supplierId !== undefined) set('supplier_id', input.supplierId);
  if (input.active !== undefined) set('active', input.active);

  if (sets.length === 0) {
    return getProduct(orgId, productId);
  }

  params.push(productId, orgId);
  try {
    const result = await query<Record<string, any>>(
      `update products
       set ${sets.join(', ')}, updated_at = now()
       where id = $${idx} and org_id = $${idx + 1}
       returning id, sku, name, supplier_id, cost_price, selling_price,
                 current_stock, reorder_point, active, created_at, updated_at`,
      params,
    );
    if (result.rowCount === 0) {
      throw new HttpError(404, 'product_not_found', 'Product not found');
    }
    return mapProduct(result.rows[0]);
  } catch (err) {
    const e = err as { code?: string; constraint?: string };
    if (e.code === '23505' && e.constraint === 'products_org_id_sku_key') {
      throw new HttpError(409, 'sku_exists', `SKU ${input.sku} already exists in this organization`);
    }
    throw err;
  }
}

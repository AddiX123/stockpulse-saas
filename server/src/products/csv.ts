import { z } from 'zod';
import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';
import { query, transaction } from '../db/pool.js';
import { HttpError } from '../http/errors.js';

const CSV_COLUMNS = [
  'sku',
  'name',
  'costPrice',
  'sellingPrice',
  'reorderPoint',
  'supplierName',
  'leadTimeDays',
  'active',
] as const;

/**
 * Spreadsheet formula injection: a cell that opens with =, +, -, @, tab or CR
 * is executed as a formula when the CSV is opened in Excel/Sheets. Prefix such
 * text fields with an apostrophe so the consumer treats them as literal text.
 */
const FORMULA_LEAD = /^[=+\-@\t\r]/;

function csvSafe(value: string): string {
  return FORMULA_LEAD.test(value) ? `'${value}` : value;
}

const rowSchema = z.object({
  sku: z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9._-]+$/, 'Invalid SKU'),
  name: z.string().trim().min(1).max(200),
  costPrice: z.string().regex(/^\d+(\.\d{1,2})?$/, 'Invalid costPrice'),
  sellingPrice: z.string().regex(/^\d+(\.\d{1,2})?$/, 'Invalid sellingPrice'),
  reorderPoint: z.coerce.number().int().min(0).max(1_000_000),
  supplierName: z.string().trim().max(120).default(''),
  leadTimeDays: z.preprocess(
    (value) => (value === '' || value === undefined ? 7 : value),
    z.coerce.number().int().min(0).max(365),
  ),
  active: z.preprocess(
    (value) => (value === '' || value === undefined ? true : value),
    z.enum(['true', 'false', '1', '0']),
  ),
});

type ImportRow = z.infer<typeof rowSchema>;

export async function exportProductsCsv(orgId: string): Promise<string> {
  const result = await query<Record<string, any>>(
    `select p.*, s.name as supplier_name, s.lead_time_days as supplier_lead_time_days
     from products p
     left join suppliers s on s.id = p.supplier_id
     where p.org_id = $1
     order by p.sku asc`,
    [orgId],
  );

  const rows = result.rows.map((row) => ({
    sku: row.sku,
    name: csvSafe(row.name),
    costPrice: row.cost_price,
    sellingPrice: row.selling_price,
    reorderPoint: row.reorder_point,
    supplierName: csvSafe(row.supplier_name ?? ''),
    leadTimeDays: row.supplier_lead_time_days ?? '',
    active: row.active ? 'true' : 'false',
  }));

  return stringify(rows, { header: true, columns: CSV_COLUMNS });
}

async function resolveSupplier(
  client: { query: (text: string, params?: unknown[]) => Promise<{ rows: Array<{ id: string }>; rowCount: number | null }> },
  orgId: string,
  name: string,
  leadTimeDays: number,
): Promise<string> {
  const found = await client.query(
    'select id from suppliers where org_id = $1 and lower(name) = lower($2) limit 1',
    [orgId, name],
  );
  if (found.rowCount && found.rows[0]) return found.rows[0].id;

  const created = await client.query(
    `insert into suppliers (org_id, name, lead_time_days, active)
     values ($1, $2, $3, true)
     returning id`,
    [orgId, name, leadTimeDays],
  );
  return created.rows[0].id;
}

export async function importProductsCsv(
  orgId: string,
  csvText: string,
  maxProducts: number = Number.POSITIVE_INFINITY,
) {
  let records: Record<string, string>[];
  try {
    records = parse(csvText, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      relax_column_count: false,
    }) as Record<string, string>[];
  } catch {
    throw new HttpError(400, 'invalid_csv', 'The CSV file could not be parsed');
  }

  if (records.length === 0) {
    throw new HttpError(422, 'csv_empty', 'The CSV contains no data rows');
  }
  if (records.length > 5000) {
    throw new HttpError(422, 'csv_too_large', 'Import at most 5,000 rows per file');
  }

  const missing = CSV_COLUMNS.filter((column) => !(column in (records[0] ?? {})));
  if (missing.length > 0) {
    throw new HttpError(422, 'csv_missing_columns', 'Missing required columns', { columns: missing });
  }

  const valid: Array<{ row: number; data: ImportRow }> = [];
  const errors: Array<{ row: number; error: string }> = [];

  records.forEach((record, index) => {
    const parsed = rowSchema.safeParse(record);
    if (!parsed.success) {
      errors.push({ row: index + 2, error: parsed.error.issues[0]?.message ?? 'Invalid row' });
    } else {
      valid.push({ row: index + 2, data: parsed.data });
    }
  });

  if (errors.length > 0) {
    throw new HttpError(422, 'csv_validation_failed', 'Fix the highlighted rows and try again', { errors });
  }

  const imported = await transaction(async (client) => {
    if (maxProducts !== Number.POSITIVE_INFINITY) {
      const existing = await client.query<{ sku: string }>(
        'select sku from products where org_id = $1',
        [orgId],
      );
      const existingSkus = new Set(existing.rows.map((row) => row.sku.toUpperCase()));
      const incoming = new Set(valid.map((row) => row.data.sku.toUpperCase()));
      const inserts = [...incoming].filter((sku) => !existingSkus.has(sku)).length;
      const current = await client.query<{ count: number }>(
        'select count(*)::int as count from products where org_id = $1 and active',
        [orgId],
      );

      if (current.rows[0].count + inserts > maxProducts) {
        throw new HttpError(
          402,
          'plan_limit_exceeded',
          `The free plan is limited to ${maxProducts} products. Upgrade to continue.`,
          { limit: maxProducts },
        );
      }
    }

    let insertedCount = 0;
    let updatedCount = 0;

    for (const { data } of valid) {
      const supplierId = data.supplierName
        ? await resolveSupplier(client, orgId, data.supplierName, data.leadTimeDays)
        : null;

      const result = await client.query<{ inserted: boolean }>(
        `insert into products
           (org_id, sku, name, supplier_id, cost_price, selling_price, reorder_point, active)
         values ($1, $2, $3, $4, $5, $6, $7, $8)
         on conflict (org_id, sku) do update set
           name = excluded.name,
           supplier_id = excluded.supplier_id,
           cost_price = excluded.cost_price,
           selling_price = excluded.selling_price,
           reorder_point = excluded.reorder_point,
           active = excluded.active,
           updated_at = now()
         returning (xmax = 0) as inserted`,
        [
          orgId,
          data.sku.toUpperCase(),
          data.name,
          supplierId,
          data.costPrice,
          data.sellingPrice,
          data.reorderPoint,
          data.active === 'true' || data.active === '1',
        ],
      );

      if (result.rows[0]?.inserted) insertedCount += 1;
      else updatedCount += 1;
    }

    return { inserted: insertedCount, updated: updatedCount };
  });

  return { ...imported, total: valid.length, errors: [] };
}

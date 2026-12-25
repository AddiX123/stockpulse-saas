import { transaction } from '../db/pool.js';
import { HttpError } from '../http/errors.js';
import { z } from 'zod';

export const stockMovementSchema = z
  .object({
    type: z.enum(['IN', 'OUT', 'ADJUSTMENT']),
    quantity: z.number().int(),
    note: z.string().trim().max(500).optional(),
    unitCost: z.string().regex(/^\d+(\.\d{1,2})?$/).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.type === 'IN' || val.type === 'OUT') {
      if (val.quantity <= 0) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${val.type} quantity must be positive` });
      }
    }
    if (val.type === 'ADJUSTMENT' && val.quantity === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'ADJUSTMENT quantity must not be zero' });
    }
  });

export type StockMovementInput = z.infer<typeof stockMovementSchema>;

export async function addStockMovement(
  orgId: string,
  productId: string,
  input: StockMovementInput,
  userId: string,
) {
  return transaction(async (client) => {
    const product = await client.query<{ id: string; name: string; current_stock: number }>(
      `select id, name, current_stock from products where id = $1 and org_id = $2 for update`,
      [productId, orgId],
    );
    if (product.rowCount === 0) {
      throw new HttpError(404, 'product_not_found', 'Product not found');
    }

    const p = product.rows[0];
    let signed: number;
    if (input.type === 'IN') signed = input.quantity;
    else if (input.type === 'OUT') signed = -input.quantity;
    else signed = input.quantity;

    const nextStock = p.current_stock + signed;
    if (nextStock < 0) {
      throw new HttpError(
        409,
        'insufficient_stock',
        `Cannot reduce ${p.name} below 0`,
        { currentStock: p.current_stock, requested: Math.abs(signed) },
      );
    }

    await client.query(
      `update products set current_stock = $1, updated_at = now() where id = $2`,
      [nextStock, p.id],
    );

    const movement = await client.query<Record<string, any>>(
      `insert into stock_movements
         (org_id, product_id, type, quantity, unit_cost, note, created_by)
       values ($1, $2, $3, $4, $5, $6, $7)
       returning id, org_id, product_id, type, quantity, unit_cost, note,
                 reference_type, reference_id, created_by, created_at`,
      [orgId, p.id, input.type, signed, input.unitCost ?? null, input.note ?? null, userId],
    );

    return movement.rows[0];
  });
}

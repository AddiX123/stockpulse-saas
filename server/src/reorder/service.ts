import { query } from '../db/pool.js';

type ReorderRow = {
  id: string;
  sku: string;
  name: string;
  supplier_id: string | null;
  supplier_name: string | null;
  current_stock: number;
  reorder_point: number;
  lead_time_days: number;
  units_demand: number;
  avg_daily_demand: string;
  target_quantity: string;
  suggested_order_quantity: number;
};

export async function getReorderSuggestions(orgId: string) {
  const result = await query<ReorderRow>(
    `with demand as (
       select product_id, coalesce(sum(-quantity), 0)::int as units
       from stock_movements
       where org_id = $1
         and quantity < 0
         and created_at >= now() - interval '30 days'
       group by product_id
     ),
     candidates as (
       select p.id,
              p.sku,
              p.name,
              p.supplier_id,
              s.name as supplier_name,
              p.current_stock,
              p.reorder_point,
              coalesce(s.lead_time_days, 7)::int as lead_time_days,
              coalesce(d.units, 0)::int as units_demand
       from products p
       left join suppliers s on s.id = p.supplier_id and s.org_id = p.org_id
       left join demand d on d.product_id = p.id
       where p.org_id = $1
         and p.active
         and p.current_stock <= p.reorder_point
     ),
     scored as (
       select *,
              reorder_point + (units_demand::numeric / 30.0) * (lead_time_days + 7) as target_quantity
       from candidates
     )
     select id,
            sku,
            name,
            supplier_id,
            supplier_name,
            current_stock,
            reorder_point,
            lead_time_days,
            units_demand,
            round(units_demand::numeric / 30.0, 2)::text as avg_daily_demand,
            round(target_quantity, 2)::text as target_quantity,
            greatest(0, ceil(target_quantity - current_stock))::int as suggested_order_quantity
     from scored
     order by suggested_order_quantity desc, current_stock asc`,
    [orgId],
  );

  return result.rows.map((row) => ({
    id: row.id,
    sku: row.sku,
    name: row.name,
    supplierId: row.supplier_id,
    supplierName: row.supplier_name,
    currentStock: row.current_stock,
    reorderPoint: row.reorder_point,
    leadTimeDays: row.lead_time_days,
    unitsDemand30d: row.units_demand,
    avgDailyDemand: Number(row.avg_daily_demand),
    targetQuantity: Number(row.target_quantity),
    suggestedOrderQuantity: row.suggested_order_quantity,
  }));
}

import { query } from '../db/pool.js';

export async function getDashboardSummary(orgId: string) {
  const [stats, movements, trendRows] = await Promise.all([
    query<{
      total_products: number;
      low_stock_count: number;
      inventory_value: string;
    }>(
      `select count(*) filter (where active)::int as total_products,
              count(*) filter (where active and current_stock <= reorder_point)::int as low_stock_count,
              coalesce(sum(case when active then current_stock * selling_price else 0 end), 0)::numeric(14,2) as inventory_value
       from products
       where org_id = $1`,
      [orgId],
    ),
    query<{ count: number }>(
      `select count(*)::int as count
       from stock_movements
       where org_id = $1 and created_at >= date_trunc('day', now())`,
      [orgId],
    ),
    query<{ day: string; quantity: number }>(
      `select to_char(date_trunc('day', created_at), 'YYYY-MM-DD') as day,
              coalesce(sum(quantity), 0)::int as quantity
       from stock_movements
       where org_id = $1
         and created_at >= now() - interval '13 days'
       group by 1
       order by 1`,
      [orgId],
    ),
  ]);

  const trendMap = new Map(trendRows.rows.map((row) => [row.day, row.quantity]));
  const trend = Array.from({ length: 14 }, (_, index) => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - (13 - index));
    const key = date.toISOString().slice(0, 10);
    return { date: key, quantity: trendMap.get(key) ?? 0 };
  });

  return {
    totalProducts: Number(stats.rows[0].total_products),
    lowStockCount: Number(stats.rows[0].low_stock_count),
    inventoryValue: Math.round(Number(stats.rows[0].inventory_value) * 100) / 100,
    todayMovements: Number(movements.rows[0].count),
    trend,
  };
}

export async function listLowStock(orgId: string) {
  const result = await query<Record<string, any>>(
    `select p.*, s.name as supplier_name,
            greatest(0, p.reorder_point * 2 - p.current_stock)::int as suggested_order_quantity
     from products p
     left join suppliers s on s.id = p.supplier_id
     where p.org_id = $1 and p.active and p.current_stock <= p.reorder_point
     order by (p.current_stock - p.reorder_point) asc, p.name asc`,
    [orgId],
  );

  return result.rows.map((row) => ({
    id: row.id,
    sku: row.sku,
    name: row.name,
    supplierName: row.supplier_name ?? null,
    currentStock: row.current_stock,
    reorderPoint: row.reorder_point,
    suggestedOrderQuantity: row.suggested_order_quantity,
  }));
}

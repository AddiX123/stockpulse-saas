import { config } from '../config.js';
import { pool, query, transaction } from './pool.js';
import { hashPassword } from '../auth/password.js';

const DEMO_PASSWORD = 'StockPulse123!';

type RecentMovement = {
  type: 'IN' | 'OUT';
  quantity: number;
  daysAgo: number;
  note: string;
};

type SeedProduct = {
  sku: string;
  name: string;
  supplier: string;
  cost: string;
  price: string;
  stock: number;
  reorder: number;
};

type SeedOrg = {
  name: string;
  plan: 'free' | 'pro' | 'enterprise';
  ownerEmail: string;
  ownerName: string;
  staffEmail?: string;
  staffName?: string;
  suppliers: Array<{ name: string; email: string; leadTimeDays: number }>;
  products: SeedProduct[];
};

const recentPatterns: RecentMovement[][] = [
  [
    { type: 'OUT', quantity: 2, daysAgo: 3, note: 'Retail sale' },
    { type: 'IN', quantity: 1, daysAgo: 1, note: 'Porter receipt' },
  ],
  [
    { type: 'IN', quantity: 3, daysAgo: 2, note: 'Supplier delivery' },
    { type: 'OUT', quantity: 1, daysAgo: 1, note: 'Retail sale' },
  ],
  [
    { type: 'OUT', quantity: 1, daysAgo: 5, note: 'Retail sale' },
    { type: 'IN', quantity: 4, daysAgo: 1, note: 'Supplier delivery' },
  ],
];

const orgs: SeedOrg[] = [
  {
    name: 'Northwind Retail',
    plan: 'pro',
    ownerEmail: 'owner@northwind.test',
    ownerName: 'Ada Whitfield',
    staffEmail: 'staff@northwind.test',
    staffName: 'Marcus Lee',
    suppliers: [
      { name: 'Metro Packaging', email: 'hello@metro.test', leadTimeDays: 3 },
      { name: 'Northside Fabrics', email: 'sales@northside.test', leadTimeDays: 7 },
      { name: 'Pacific Components', email: 'orders@pacific.test', leadTimeDays: 14 },
      { name: 'QuickShip Supplies', email: 'support@quickship.test', leadTimeDays: 1 },
    ],
    products: [
      { sku: 'NIT-001', name: 'Cotton T-Shirt L', supplier: 'Metro Packaging', cost: '6.50', price: '24.99', stock: 120, reorder: 40 },
      { sku: 'NIT-002', name: 'Cotton T-Shirt M', supplier: 'Metro Packaging', cost: '6.50', price: '24.99', stock: 85, reorder: 40 },
      { sku: 'NIT-003', name: 'Hoodie Black', supplier: 'Northside Fabrics', cost: '18.00', price: '59.99', stock: 35, reorder: 20 },
      { sku: 'NIT-004', name: 'Hoodie Grey', supplier: 'Northside Fabrics', cost: '18.00', price: '59.99', stock: 8, reorder: 20 },
      { sku: 'NIT-005', name: 'Baseball Cap', supplier: 'QuickShip Supplies', cost: '4.20', price: '22.00', stock: 200, reorder: 60 },
      { sku: 'NIT-006', name: 'Beanie Navy', supplier: 'QuickShip Supplies', cost: '5.00', price: '26.00', stock: 15, reorder: 25 },
      { sku: 'NIT-007', name: 'Water Bottle 750ml', supplier: 'Metro Packaging', cost: '7.75', price: '29.99', stock: 60, reorder: 30 },
      { sku: 'NIT-008', name: 'Tote Bag', supplier: 'Northside Fabrics', cost: '3.10', price: '19.99', stock: 140, reorder: 50 },
      { sku: 'NIT-009', name: 'Socks 3-Pack', supplier: 'QuickShip Supplies', cost: '2.40', price: '14.99', stock: 90, reorder: 35 },
      { sku: 'NIT-010', name: 'Leather Wallet', supplier: 'Pacific Components', cost: '22.00', price: '79.99', stock: 12, reorder: 15 },
    ],
  },
  {
    name: 'BlueCart Wholesale',
    plan: 'enterprise',
    ownerEmail: 'owner@bluecart.test',
    ownerName: 'Priya Raman',
    suppliers: [
      { name: 'FoodSource Co', email: 'orders@foodsource.test', leadTimeDays: 2 },
      { name: 'PackRight', email: 'hello@packright.test', leadTimeDays: 5 },
      { name: 'SteelWorks', email: 'procurement@steelworks.test', leadTimeDays: 21 },
      { name: 'BrewSupplies', email: 'beans@brewsources.test', leadTimeDays: 4 },
    ],
    products: [
      { sku: 'BOT-1000', name: 'Bottled Water 12x1L', supplier: 'FoodSource Co', cost: '4.20', price: '9.99', stock: 800, reorder: 200 },
      { sku: 'BOT-1002', name: 'Sparkling Water 12x1L', supplier: 'FoodSource Co', cost: '5.10', price: '11.99', stock: 320, reorder: 150 },
      { sku: 'SNK-2000', name: 'Ceramic Mug', supplier: 'PackRight', cost: '3.80', price: '16.99', stock: 450, reorder: 120 },
      { sku: 'SNK-2001', name: 'Travel Tumbler', supplier: 'PackRight', cost: '8.50', price: '27.99', stock: 95, reorder: 60 },
      { sku: 'KIT-3000', name: 'Coffee Sampler', supplier: 'BrewSupplies', cost: '12.00', price: '34.99', stock: 60, reorder: 40 },
      { sku: 'KIT-3001', name: 'Tea Collection', supplier: 'BrewSupplies', cost: '9.75', price: '29.99', stock: 25, reorder: 45 },
      { sku: 'HOME-4000', name: 'Bamboo Cutting Board', supplier: 'PackRight', cost: '14.00', price: '44.99', stock: 70, reorder: 35 },
      { sku: 'HOME-4001', name: 'Silicone Spatula Set', supplier: 'PackRight', cost: '6.25', price: '22.50', stock: 180, reorder: 80 },
      { sku: 'PART-5000', name: 'Steel Bolt Pack', supplier: 'SteelWorks', cost: '2.10', price: '8.99', stock: 1200, reorder: 400 },
      { sku: 'PART-5001', name: 'Bearing Unit', supplier: 'SteelWorks', cost: '18.75', price: '64.99', stock: 45, reorder: 60 },
    ],
  },
];

async function addMovement(
  orgId: string,
  productId: string,
  userId: string,
  type: 'IN' | 'OUT' | 'ADJUSTMENT',
  quantity: number,
  createdAt: Date,
  unitCost: string,
  note: string | null,
) {
  await query(
    `insert into stock_movements
       (org_id, product_id, type, quantity, unit_cost, note, created_by, created_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [orgId, productId, type, quantity, unitCost, note, userId, createdAt],
  );
}

async function seedOrg(org: SeedOrg, passwordHash: string) {
  const orgResult = await query<{ id: string }>(
    `insert into organizations (name, plan_tier, subscription_status)
     values ($1, $2, 'active')
     returning id`,
    [org.name, org.plan],
  );
  const orgId = orgResult.rows[0].id;

  const ownerResult = await query<{ id: string }>(
    `insert into users (org_id, email, name, role, password_hash)
     values ($1, $2, $3, 'owner', $4)
     returning id`,
    [orgId, org.ownerEmail, org.ownerName, passwordHash],
  );
  const ownerId = ownerResult.rows[0].id;

  let staffId: string | null = null;
  if (org.staffEmail && org.staffName) {
    const staffResult = await query<{ id: string }>(
      `insert into users (org_id, email, name, role, password_hash)
       values ($1, $2, $3, 'staff', $4)
       returning id`,
      [orgId, org.staffEmail, org.staffName, passwordHash],
    );
    staffId = staffResult.rows[0].id;
  }

  const supplierIds = new Map<string, string>();
  for (const supplier of org.suppliers) {
    const result = await query<{ id: string }>(
      `insert into suppliers (org_id, name, contact_email, lead_time_days)
       values ($1, $2, $3, $4)
       returning id`,
      [orgId, supplier.name, supplier.email, supplier.leadTimeDays],
    );
    supplierIds.set(supplier.name, result.rows[0].id);
  }

  for (const [index, product] of org.products.entries()) {
    const supplierId = supplierIds.get(product.supplier);
    if (!supplierId) throw new Error(`Missing supplier ${product.supplier} for ${product.sku}`);

    const inserted = await query<{ id: string }>(
      `insert into products
         (org_id, sku, name, supplier_id, cost_price, selling_price, current_stock, reorder_point)
       values ($1, $2, $3, $4, $5, $6, $7, $8)
       returning id`,
      [orgId, product.sku, product.name, supplierId, product.cost, product.price, product.stock, product.reorder],
    );
    const productId = inserted.rows[0].id;

    const recent = recentPatterns[index % recentPatterns.length];
    const recentNet = recent.reduce(
      (sum, movement) => sum + (movement.type === 'OUT' ? -movement.quantity : movement.quantity),
      0,
    );
    const initialQty = product.stock - recentNet;
    if (initialQty <= 0) {
      throw new Error(`Initial stock would be non-positive for ${product.sku}: ${initialQty}`);
    }

    await addMovement(
      orgId,
      productId,
      ownerId,
      'IN',
      initialQty,
      new Date(Date.now() - 60 * 24 * 60 * 60 * 1000),
      product.cost,
      'Initial inventory receipt',
    );

    for (const movement of recent) {
      await addMovement(
        orgId,
        productId,
        staffId ?? ownerId,
        movement.type,
        movement.type === 'OUT' ? -movement.quantity : movement.quantity,
        new Date(Date.now() - movement.daysAgo * 24 * 60 * 60 * 1000),
        product.cost,
        movement.note,
      );
    }
  }

  return { orgId, productCount: org.products.length };
}

async function main() {
  if (config.nodeEnv === 'production') {
    throw new Error('Refusing to run the demo seed in production');
  }

  await transaction(async (client) => {
    await client.query(
      'truncate table webhook_events, stock_movements, products, suppliers, users, organizations restart identity cascade',
    );
  });

  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const results: Array<{ orgId: string; productCount: number }> = [];

  for (const org of orgs) {
    results.push(await seedOrg(org, passwordHash));
  }

  const counts = await query<{ table_name: string; count: string }>(
    `select 'organizations' as table_name, count(*)::text as count from organizations
     union all select 'users', count(*)::text from users
     union all select 'suppliers', count(*)::text from suppliers
     union all select 'products', count(*)::text from products
     union all select 'stock_movements', count(*)::text from stock_movements`,
  );

  console.log('Seed complete:');
  for (const row of counts.rows) console.log(`  ${row.table_name}: ${row.count}`);
  console.log('  demo login: owner@northwind.test / StockPulse123!');
  console.log('  demo login: owner@bluecart.test / StockPulse123!');
  console.log('  demo login: staff@northwind.test / StockPulse123!');
  console.log(results);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

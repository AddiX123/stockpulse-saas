BEGIN;

-- StockPulse PostgreSQL schema
-- Multi-tenant B2B inventory, supplier, and stock-movement SaaS.
-- Every tenant-owned table carries org_id and is scoped to that organization.

create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  plan_tier text not null default 'free'
    check (plan_tier in ('free', 'pro', 'enterprise')),
  subscription_status text not null default 'trial'
    check (subscription_status in ('trial', 'active', 'past_due', 'canceled')),
  created_at timestamptz not null default now()
);

create table users (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  email text not null
    check (email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  name text not null check (length(btrim(name)) between 1 and 80),
  role text not null check (role in ('owner', 'staff')),
  password_hash text not null,
  created_at timestamptz not null default now()
);

create unique index users_email_lower_unique on users (lower(email));
create index users_org_idx on users (org_id);

create table suppliers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  contact_email text
    check (contact_email is null or contact_email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  lead_time_days integer not null default 7
    check (lead_time_days >= 0 and lead_time_days <= 365),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index suppliers_org_email_unique
  on suppliers (org_id, lower(contact_email))
  where contact_email is not null;
create index suppliers_org_idx on suppliers (org_id, active);
create unique index suppliers_id_org_unique on suppliers (id, org_id);

create table products (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  sku text not null check (sku ~ '^[A-Za-z0-9._-]{1,64}$'),
  name text not null check (length(btrim(name)) between 1 and 200),
  supplier_id uuid,
  cost_price numeric(12,2) not null check (cost_price >= 0),
  selling_price numeric(12,2) not null check (selling_price >= 0),
  current_stock integer not null default 0 check (current_stock >= 0),
  reorder_point integer not null default 0 check (reorder_point >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, sku),
  unique (id, org_id),
  constraint products_supplier_org_fk
    foreign key (supplier_id, org_id)
    references suppliers (id, org_id)
    on delete restrict
);

create index products_org_active_idx on products (org_id, active) where active;
create index products_org_supplier_idx on products (org_id, supplier_id);
create index products_org_sku_lower_idx on products (org_id, lower(sku));

create table stock_movements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  product_id uuid not null,
  type text not null check (type in ('IN', 'OUT', 'ADJUSTMENT')),
  quantity integer not null,
  unit_cost numeric(12,2) check (unit_cost is null or unit_cost >= 0),
  reference_type text
    check (reference_type is null or reference_type in ('ORDER', 'ORDER_CANCELLATION', 'MANUAL')),
  reference_id uuid,
  note text check (note is null or length(note) <= 500),
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint stock_movements_signed_quantity check (
    (type = 'IN' and quantity > 0) or
    (type = 'OUT' and quantity < 0) or
    (type = 'ADJUSTMENT' and quantity <> 0)
  ),
  constraint stock_movements_product_org_fk
    foreign key (product_id, org_id)
    references products (id, org_id)
    on delete cascade
);

create index stock_movements_org_product_time_idx
  on stock_movements (org_id, product_id, created_at desc);
create index stock_movements_org_time_idx
  on stock_movements (org_id, created_at desc);

create table webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('stripe', 'razorpay')),
  event_id text not null,
  event_type text not null,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  unique (provider, event_id)
);

create index webhook_events_received_idx on webhook_events (received_at desc);

COMMIT;

create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  plan_tier text not null default 'starter'
    check (plan_tier in ('starter','growth','scale')),
  subscription_status text not null default 'trial'
    check (subscription_status in ('trial','active','past_due','canceled')),
  created_at timestamptz not null default now()
);

create table users (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  email text not null
    check (email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  name text not null check (length(btrim(name)) between 1 and 80),
  role text not null check (role in ('owner','manager','staff')),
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

create table products (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  sku text not null check (sku ~ '^[A-Za-z0-9._-]{1,64}$'),
  name text not null check (length(btrim(name)) between 1 and 200),
  supplier_id uuid references suppliers(id) on delete set null,
  cost_price numeric(12,2) not null check (cost_price >= 0),
  selling_price numeric(12,2) not null check (selling_price >= 0),
  current_stock integer not null default 0 check (current_stock >= 0),
  reorder_point integer not null default 0 check (reorder_point >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, sku)
);

create index products_org_active_idx on products (org_id, active) where active;
create index products_org_supplier_idx on products (org_id, supplier_id);

create table stock_movements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  type text not null check (type in ('IN','OUT','ADJUSTMENT')),
  quantity integer not null,
  unit_cost numeric(12,2) check (unit_cost is null or unit_cost >= 0),
  reference_type text check (reference_type is null or reference_type in ('ORDER','ORDER_CANCELLATION','MANUAL')),
  reference_id uuid,
  note text check (note is null or length(note) <= 500),
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint stock_movements_signed_quantity check (
    (type = 'IN' and quantity > 0) or
    (type = 'OUT' and quantity < 0) or
    (type = 'ADJUSTMENT' and quantity <> 0)
  )
);

create index stock_movements_org_product_time_idx
  on stock_movements (org_id, product_id, created_at desc);
create index stock_movements_org_time_idx
  on stock_movements (org_id, created_at desc);

create table sales_orders (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  order_number text not null
    check (order_number ~ '^ORD-[0-9]{8}-[A-F0-9]{8}$'),
  customer_name text not null check (length(btrim(customer_name)) between 1 and 120),
  customer_email text
    check (customer_email is null or customer_email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  status text not null default 'DRAFT'
    check (status in ('DRAFT','CONFIRMED','CANCELLED')),
  notes text check (notes is null or length(notes) <= 1000),
  subtotal numeric(12,2) not null default 0 check (subtotal >= 0),
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  cancelled_at timestamptz,
  unique (org_id, order_number)
);

create index sales_orders_org_created_idx on sales_orders (org_id, created_at desc);
create index sales_orders_org_status_idx on sales_orders (org_id, status);

create table sales_order_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  order_id uuid not null references sales_orders(id) on delete cascade,
  product_id uuid not null references products(id) on delete restrict,
  quantity integer not null check (quantity > 0 and quantity <= 1000000),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  line_total numeric(12,2) not null
    generated always as (quantity * unit_price) stored,
  unique (order_id, product_id)
);

create index sales_order_items_order_idx on sales_order_items (order_id);
create index sales_order_items_product_idx on sales_order_items (product_id);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  user_agent text,
  ip inet
);

create index sessions_user_idx on sessions (user_id);
create index sessions_expires_idx on sessions (expires_at);

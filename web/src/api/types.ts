export type Role = 'owner' | 'staff';

export type User = {
  id: string;
  email: string;
  name: string;
  role: Role;
  orgId: string;
};

export type Organization = {
  id: string;
  name: string;
  planTier: 'free' | 'pro' | 'enterprise';
  subscriptionStatus: 'trial' | 'active' | 'past_due' | 'canceled';
};

export type AuthResponse = {
  user: User;
  organization: Organization;
};

export type Product = {
  id: string;
  sku: string;
  name: string;
  supplierId: string | null;
  supplierName: string | null;
  costPrice: string;
  sellingPrice: string;
  currentStock: number;
  reorderPoint: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ProductDetail = Product & {
  movements: Array<{
    id: string;
    type: 'IN' | 'OUT' | 'ADJUSTMENT';
    quantity: number;
    unitCost: string | null;
    note: string | null;
    createdAt: string;
  }>;
};

export type Supplier = {
  id: string;
  name: string;
  contactEmail: string | null;
  leadTimeDays: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type LowStockItem = {
  id: string;
  sku: string;
  name: string;
  supplierName: string | null;
  currentStock: number;
  reorderPoint: number;
  suggestedOrderQuantity: number;
};

export type TrendPoint = {
  date: string;
  quantity: number;
};

export type DashboardSummary = {
  totalProducts: number;
  lowStockCount: number;
  inventoryValue: number;
  todayMovements: number;
  trend: TrendPoint[];
};

export type PaginatedProducts = {
  items: Product[];
  total: number;
  limit: number;
  offset: number;
};

export type ProductInput = {
  sku: string;
  name: string;
  costPrice: string;
  sellingPrice: string;
  reorderPoint: number;
  supplierId: string | null;
  active?: boolean;
};

export type ProductPatch = Partial<
  Pick<Product, 'sku' | 'name' | 'costPrice' | 'sellingPrice' | 'reorderPoint' | 'supplierId' | 'active'>
>;

export type SupplierInput = {
  name: string;
  contactEmail: string | null;
  leadTimeDays: number;
  active?: boolean;
};

export type SupplierPatch = Partial<
  Pick<Supplier, 'name' | 'contactEmail' | 'leadTimeDays' | 'active'>
>;

export type BillingStatus = {
  plan: 'free' | 'pro' | 'enterprise';
  status: 'trial' | 'active' | 'past_due' | 'incomplete' | 'unpaid' | 'canceled';
  lifetimePro: boolean;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  pastDueSince: string | null;
  billingConfigured: boolean;
  hasCustomer: boolean;
  canManageBilling: boolean;
  limits: { products: { used: number; max: number | null } };
};

export type PaginatedSuppliers = {
  items: Supplier[];
  total: number;
  limit: number;
  offset: number;
};

export type ImportResult = {
  inserted: number;
  updated: number;
  total: number;
  errors: unknown[];
};

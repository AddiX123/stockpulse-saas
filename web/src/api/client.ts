import type {
  AuthResponse,
  DashboardSummary,
  ImportResult,
  LowStockItem,
  PaginatedProducts,
  PaginatedSuppliers,
  Product,
  ProductDetail,
  ProductInput,
  ProductPatch,
  Supplier,
  SupplierInput,
  SupplierPatch,
} from './types';

const runtimeConfig = (
  window as Window & { __STOCKPULSE_CONFIG__?: { apiBase?: string } }
).__STOCKPULSE_CONFIG__;
const API_BASE =
  runtimeConfig?.apiBase || import.meta.env.VITE_API_BASE || '/api';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type Options = RequestInit & { json?: unknown };

async function apiFetch<T>(path: string, options: Options = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.json !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    body: options.json === undefined ? options.body : JSON.stringify(options.json),
    credentials: 'include',
  });

  if (response.status === 204) return undefined as T;

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.error?.code ?? 'request_failed',
      data?.error?.message ?? 'Request failed',
      data?.error?.details,
    );
  }

  return data as T;
}

export const api = {
  login: (body: { email: string; password: string }) =>
    apiFetch<AuthResponse>('/auth/login', { method: 'POST', json: body }),
  signup: (body: { organizationName: string; name: string; email: string; password: string }) =>
    apiFetch<AuthResponse>('/auth/register', { method: 'POST', json: body }),
  logout: () => apiFetch<void>('/auth/logout', { method: 'POST' }),
  me: () => apiFetch<AuthResponse>('/auth/me'),

  products: {
    list: (params: { search?: string; lowStock?: boolean; includeInactive?: boolean; limit?: number; offset?: number } = {}) => {
      const search = new URLSearchParams();
      if (params.search) search.set('search', params.search);
      if (params.lowStock !== undefined) search.set('lowStock', String(params.lowStock));
      if (params.includeInactive !== undefined) search.set('includeInactive', String(params.includeInactive));
      if (params.limit) search.set('limit', String(params.limit));
      if (params.offset) search.set('offset', String(params.offset));
      const query = search.toString();
      return apiFetch<PaginatedProducts>(`/products${query ? `?${query}` : ''}`);
    },
    detail: (id: string) => apiFetch<ProductDetail>(`/products/${id}`),
    create: (body: ProductInput) =>
      apiFetch<Product>('/products', { method: 'POST', json: body }),
    update: (id: string, body: ProductPatch) =>
      apiFetch<Product>(`/products/${id}`, { method: 'PATCH', json: body }),
    stock: (id: string, body: { type: 'IN' | 'OUT' | 'ADJUSTMENT'; quantity: number; note?: string; unitCost?: string }) =>
      apiFetch<{ id: string; type: string; quantity: number }>(`/products/${id}/stock-movements`, {
        method: 'POST',
        json: body,
      }),
    exportCsv: () => `${API_BASE}/products/export.csv`,
    importCsv: (csv: string) =>
      apiFetch<ImportResult>('/products/import', { method: 'POST', body: csv, headers: { 'Content-Type': 'text/csv' } }),
  },

  suppliers: {
    list: (params: { search?: string; active?: boolean; limit?: number; offset?: number } = {}) => {
      const search = new URLSearchParams();
      if (params.search) search.set('search', params.search);
      if (params.active !== undefined) search.set('active', String(params.active));
      if (params.limit) search.set('limit', String(params.limit));
      if (params.offset) search.set('offset', String(params.offset));
      const query = search.toString();
      return apiFetch<PaginatedSuppliers>(`/suppliers${query ? `?${query}` : ''}`);
    },
    create: (body: SupplierInput) =>
      apiFetch<Supplier>('/suppliers', { method: 'POST', json: body }),
    update: (id: string, body: SupplierPatch) =>
      apiFetch<Supplier>(`/suppliers/${id}`, { method: 'PATCH', json: body }),
    remove: (id: string) => apiFetch<void>(`/suppliers/${id}`, { method: 'DELETE' }),
  },

  dashboard: {
    summary: () => apiFetch<DashboardSummary>('/dashboard/summary'),
    lowStock: () => apiFetch<LowStockItem[]>('/dashboard/low-stock'),
  },
};

export function money(value: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
}

export function number(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

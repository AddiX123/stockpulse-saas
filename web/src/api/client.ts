import type {
  AuthResponse,
  BillingStatus,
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
  window as Window & {
    __STOCKPULSE_CONFIG__?: { apiBase?: string; staticPreview?: boolean };
  }
).__STOCKPULSE_CONFIG__;
const queryApi = new URLSearchParams(window.location.search).get('api') ?? '';
const storedApi = (() => {
  try {
    return localStorage.getItem('stockpulse_api_base') ?? '';
  } catch {
    return '';
  }
})();
const configuredApi =
  queryApi || storedApi || runtimeConfig?.apiBase || import.meta.env.VITE_API_BASE || '';

const configuredBase = configuredApi.replace(/\/+$/, '');
export const API_SETUP_REQUIRED = runtimeConfig?.staticPreview === true && !configuredApi;
export const STATIC_PREVIEW = runtimeConfig?.staticPreview === true && !configuredApi;
export const API_BASE = configuredApi
  ? (configuredBase.endsWith('/api') ? configuredBase : `${configuredBase}/api`)
  : STATIC_PREVIEW
    ? ''
    : '/api';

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

const API_TIMEOUT_MS = 10_000;

async function apiFetch<T>(path: string, options: Options = {}): Promise<T> {
  if (STATIC_PREVIEW) {
    return Promise.reject(
      new ApiError(
        0,
        'api_static_preview',
        'GitHub Pages is a static preview. Sign-up and sign-in need the hosted API.',
      ),
    );
  }

  const headers = new Headers(options.headers);
  if (options.json !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      body: options.json === undefined ? options.body : JSON.stringify(options.json),
      credentials: 'include',
      signal: controller.signal,
    });
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') {
      throw new ApiError(
        0,
        'api_timeout',
        `The API at ${API_BASE} did not respond in time. Check the API URL and your network connection.`,
      );
    }
    throw new ApiError(
      0,
      'network_error',
      `Could not reach the API at ${API_BASE}. Check that the API is running and that this web app is allowed to call it (same origin or CORS).`,
    );
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 204) return undefined as T;

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    throw new ApiError(
      response.status,
      'unexpected_response',
      `The server at ${API_BASE} returned a non-JSON response (HTTP ${response.status}). Check that the API URL points to the API, not the web frontend.`,
    );
  }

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
  config: () => apiFetch<{ googleClientId: string | null }>('/config'),
  health: () => apiFetch<{ status: string; db: string }>('/health'),
  googleLogin: (credential: string) =>
    apiFetch<AuthResponse>('/auth/google', { method: 'POST', json: { credential } }),
  billing: {
    status: () => apiFetch<BillingStatus>('/billing/status'),
    checkout: (plan: 'pro' | 'enterprise' | 'lifetime', interval?: 'monthly' | 'annual') =>
      apiFetch<{ url: string }>('/billing/checkout', { method: 'POST', json: { plan, interval } }),
    portal: () => apiFetch<{ url: string }>('/billing/portal', { method: 'POST' }),
  },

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

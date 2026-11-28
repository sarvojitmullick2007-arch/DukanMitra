const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000'
const TOKEN_KEY = 'dm_token'
export const DEMO_TOKEN = 'demo-temporary-token'
export const isDemo = () => getToken() === DEMO_TOKEN
export function loginDemo() { localStorage.setItem(TOKEN_KEY, DEMO_TOKEN) }

export function getToken(): string | null { return localStorage.getItem(TOKEN_KEY) }
export function setToken(token: string) { localStorage.setItem(TOKEN_KEY, token) }
export function clearToken() { localStorage.removeItem(TOKEN_KEY) }

export async function authFetch(path: string, opts: RequestInit = {}) {
  const token = getToken()
  const headers = new Headers(opts.headers)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (opts.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  const response = await fetch(`${API_URL}${path}`, { ...opts, headers })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new Error(body.error ?? `Request failed (${response.status}).`)
  }
  return response.json()
}

export type AuthResult = { token: string; user: { id: string; email: string; name: string }; shopId: string }
export const register = (email: string, password: string, name?: string, shopName?: string) =>
  authFetch('/api/auth/register', { method: 'POST', body: JSON.stringify({ email, password, name, shopName }) }) as Promise<AuthResult>
export const login = (email: string, password: string) =>
  authFetch('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }) as Promise<AuthResult>

export type Product = {
  id: string; name: string; brand: string | null; variant: string | null; baseUnit: string
  sellingPrice: string | null; purchaseCost: string | null; lowStockThreshold: string
  inventory: { quantityBase: string } | null
}
export type ProductInput = {
  name: string; brand?: string; variant?: string; baseUnit: string
  sellingPrice?: number; purchaseCost?: number; lowStockThreshold?: number; quantityBase?: number
}
export const listProducts = () => authFetch('/api/products') as Promise<Product[]>
export const createProduct = (input: ProductInput) => authFetch('/api/products', { method: 'POST', body: JSON.stringify(input) }) as Promise<Product>
export const updateProduct = (id: string, input: Partial<ProductInput>) => authFetch(`/api/products/${id}`, { method: 'PATCH', body: JSON.stringify(input) }) as Promise<Product>
export const deleteProduct = (id: string) => authFetch(`/api/products/${id}`, { method: 'DELETE' })

export type Summary = { todaySales: number; todayPurchases: number; inventoryValue: number; lowStock: number }
export const getSummary = () => authFetch('/api/insights/summary') as Promise<Summary>
export const getSales = (period: 'today' | 'week' | 'month') => authFetch(`/api/insights/sales?period=${period}`) as Promise<{ period: string; total: number; series: { d: string; v: number }[] }>
export const getTopMovers = () => authFetch('/api/insights/top-movers') as Promise<{ top: { name: string; brand: string | null; variant: string | null; qty: number }[]; slow: { name: string; brand: string | null; variant: string | null; qty: number }[] }>

export type TxRecord = {
  id: string; type: string; amount: string | null; createdAt: string; source: string; note: string | null
  sale: null | { items: { quantityBase: string; product: { name: string } }[] }
  purchase: null | { items: { quantityBase: string; product: { name: string } }[] }
}
export const getTransactions = () => authFetch('/api/insights/transactions') as Promise<TxRecord[]>

export type Reminder = { id: string; text: string; dueAt: string; frequency: 'ONCE' | 'DAILY' | 'WEEKLY'; completedAt: string | null }
export const listReminders = () => authFetch('/api/reminders') as Promise<Reminder[]>
export const createReminder = (text: string, dueAt: string, frequency: 'ONCE' | 'DAILY' | 'WEEKLY' = 'ONCE') => authFetch('/api/reminders', { method: 'POST', body: JSON.stringify({ text, dueAt, frequency }) }) as Promise<Reminder>
export const updateReminder = (id: string, patch: { text?: string; dueAt?: string; frequency?: 'ONCE' | 'DAILY' | 'WEEKLY'; completed?: boolean }) => authFetch(`/api/reminders/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }) as Promise<Reminder>
export const deleteReminder = (id: string) => authFetch(`/api/reminders/${id}`, { method: 'DELETE' })

export type Shop = { id: string; name: string; currency: string; ownerName: string; ownerEmail: string }
export const getShop = () => authFetch('/api/shop') as Promise<Shop>
export const updateShop = (patch: { name?: string; currency?: string; ownerName?: string }) => authFetch('/api/shop', { method: 'PATCH', body: JSON.stringify(patch) }) as Promise<Shop>

export function logout() { clearToken() }
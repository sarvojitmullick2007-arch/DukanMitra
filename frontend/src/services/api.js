const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000'
const TOKEN_KEY = 'dm_token'

export function getToken() { return localStorage.getItem(TOKEN_KEY) }
export function setToken(token) { localStorage.setItem(TOKEN_KEY, token) }
export function clearToken() { localStorage.removeItem(TOKEN_KEY) }

export async function authFetch(path, opts = {}) {
  const token = getToken()
  const headers = new Headers(opts.headers)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (opts.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  const response = await fetch(`${API_URL}${path}`, { ...opts, headers })
  if (!response.ok) {
    if (response.status === 401) { clearToken(); window.dispatchEvent(new Event('dm:unauthorized')) }
    const body = await response.json().catch(() => ({}))
    throw new Error(body.error ?? `Request failed (${response.status}).`)
  }
  return response.json()
}

export const register = (email, password, name, shopName) =>
  authFetch('/api/auth/register', { method: 'POST', body: JSON.stringify({ email, password, name, shopName }) })
export const login = (email, password) =>
  authFetch('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })

export const listProducts = () => authFetch('/api/products')
export const createProduct = (input) => authFetch('/api/products', { method: 'POST', body: JSON.stringify(input) })
export const updateProduct = (id, input) => authFetch(`/api/products/${id}`, { method: 'PATCH', body: JSON.stringify(input) })
export const deleteProduct = (id) => authFetch(`/api/products/${id}`, { method: 'DELETE' })

export const getSummary = () => authFetch('/api/insights/summary')
export const getSales = (period) => authFetch(`/api/insights/sales?period=${period}`)
export const getTopMovers = () => authFetch('/api/insights/top-movers')

export const getTransactions = () => authFetch('/api/insights/transactions')

export const listReminders = () => authFetch('/api/reminders')
export const createReminder = (text, dueAt, frequency = 'ONCE') => authFetch('/api/reminders', { method: 'POST', body: JSON.stringify({ text, dueAt, frequency }) })
export const updateReminder = (id, patch) => authFetch(`/api/reminders/${id}`, { method: 'PATCH', body: JSON.stringify(patch) })
export const deleteReminder = (id) => authFetch(`/api/reminders/${id}`, { method: 'DELETE' })

export const getShop = () => authFetch('/api/shop')
export const updateShop = (patch) => authFetch('/api/shop', { method: 'PATCH', body: JSON.stringify(patch) })

export function logout() { clearToken() }
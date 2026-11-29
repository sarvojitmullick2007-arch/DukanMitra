import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import { login, register } from './services/api'

const TEST_EMAIL = import.meta.env.VITE_TEST_EMAIL
const TEST_PASSWORD = import.meta.env.VITE_TEST_PASSWORD
const canAutofill = Boolean(import.meta.env.DEV && TEST_EMAIL && TEST_PASSWORD)

export default function Login({ onAuthed }) {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [shopName, setShopName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault(); setError(''); setBusy(true)
    try {
      const result = mode === 'login'
        ? await login(email, password)
        : await register(email, password, name || undefined, shopName || undefined)
      onAuthed(result.token)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    } finally { setBusy(false) }
  }

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20, backgroundColor: '#3b2a1f', backgroundImage: 'radial-gradient(circle at 18% 28%, rgba(255,255,255,.05) 0 1px, transparent 1.5px), radial-gradient(circle at 72% 64%, rgba(0,0,0,.22) 0 1px, transparent 1.5px), repeating-linear-gradient(45deg, rgba(255,255,255,.022) 0 2px, transparent 2px 5px), repeating-linear-gradient(-45deg, rgba(0,0,0,.05) 0 2px, transparent 2px 6px), linear-gradient(135deg,#4a3426 0%,#3b2a1f 55%,#2b1d15 100%)', backgroundSize: '7px 7px,11px 11px,6px 6px,9px 9px,100% 100%', backgroundAttachment: 'fixed' }}>
      <form onSubmit={submit} style={{ width: 360, background: '#fff8e3', color: '#302417', borderRadius: 18, padding: 28, boxShadow: '0 20px 60px rgba(0,0,0,.35)' }}>
        <div className="brand" style={{ gap: 10, marginBottom: 18 }}>
          <div className="brandmark"><Sparkles size={18} /></div>
          <span>Dukaan<span>Mitra</span></span>
        </div>
        <h2 style={{ margin: '0 0 4px', fontSize: 22 }}>{mode === 'login' ? 'Welcome back' : 'Create your shop account'}</h2>
        <p style={{ margin: '0 0 18px', color: '#667', fontSize: 14 }}>Voice-first inventory for your store.</p>
        {mode === 'register' && <>
          <label style={field}>Your name<input style={input} value={name} onChange={e => setName(e.target.value)} placeholder="Arjun Kumar" /></label>
          <label style={field}>Shop name<input style={input} value={shopName} onChange={e => setShopName(e.target.value)} placeholder="Kumar Store" /></label>
        </>}
        <label style={field}>Email<input style={input} type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /></label>
        <label style={field}>Password<input style={input} type="password" required minLength={6} value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 6 characters" /></label>
        {error && <p style={{ color: '#d33', fontSize: 13, margin: '4px 0 10px' }}>{error}</p>}
        <button className="primary" disabled={busy} style={{ width: '100%', marginTop: 6 }}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
        <button type="button" onClick={() => { setMode(m => m === 'login' ? 'register' : 'login'); setError('') }} style={link}>
          {mode === 'login' ? 'New here? Create an account' : 'Have an account? Sign in'}
        </button>
        {canAutofill && mode === 'login' && <button type="button" onClick={() => { setEmail(TEST_EMAIL); setPassword(TEST_PASSWORD); setError('') }} style={{ ...link, marginTop: 4, color: '#889' }}>Autofill Test Credentials</button>}
      </form>
    </div>
  )
}

const field = { display: 'block', fontSize: 13, color: '#445', marginBottom: 12 }
const input = { display: 'block', width: '100%', boxSizing: 'border-box', marginTop: 4, padding: '10px 12px', borderRadius: 10, border: '1px solid #dde2ee', fontSize: 14, outline: 'none' }
const link = { display: 'block', width: '100%', background: 'none', border: 'none', color: '#5873ed', fontSize: 13, marginTop: 12, cursor: 'pointer' }
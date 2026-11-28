import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Bell, Box, ChevronRight, CircleHelp, LayoutDashboard, Menu, Mic, MicOff,
  MoreHorizontal, PackagePlus, Play, Plus, Search, Settings, Sparkles,
  TrendingUp, Volume2, X, Zap, ArrowUpRight, AlertTriangle, ReceiptText,
  Trash2, Pencil, LogOut, Calendar, Check
} from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { uploadRecording, interpret, execute } from './services/voice-api'
import * as api from './services/api'
import Login from './Login'

type Product = { id: string; name: string; brand: string; variant: string; qty: number; unit: string; price: number; cost: number; threshold: number; color: string }
type Tx = { id: string; type: string; item: string; qty: string; amount: number; time: string; status: string }
type Chat = { role: 'user' | 'ai'; text: string; tag?: string }
type Mover = { name: string; qty: number }

const palette = ['#ffba35', '#ff785a', '#f29d19', '#e67918', '#19a786', '#e6a531', '#f18a22']
const colorFor = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return palette[Math.abs(h) % palette.length] }
const money = (n: number) => `₹${(n || 0).toLocaleString('en-IN')}`
const nav = [['Overview', LayoutDashboard], ['Voice Assistant', Mic], ['Inventory', Box], ['Transactions', ReceiptText], ['Analytics', TrendingUp], ['Alerts', Bell], ['Settings', Settings]] as const

const DEMO_PRODUCTS: Product[] = [
  { id: 'd1', name: 'Parle-G', brand: 'Parle', variant: '800g pack', qty: 4, unit: 'packs', price: 72, cost: 58, threshold: 10, color: colorFor('Parle-G') },
  { id: 'd2', name: 'Maggi Noodles', brand: 'Nestlé', variant: '70g pack', qty: 28, unit: 'packs', price: 14, cost: 11, threshold: 12, color: colorFor('Maggi Noodles') },
  { id: 'd3', name: 'Amul Taaza Milk', brand: 'Amul', variant: '500ml', qty: 6, unit: 'packets', price: 29, cost: 25, threshold: 12, color: colorFor('Amul Taaza Milk') },
  { id: 'd4', name: 'Tata Salt', brand: 'Tata', variant: '1kg', qty: 18, unit: 'packs', price: 30, cost: 25, threshold: 8, color: colorFor('Tata Salt') },
  { id: 'd5', name: 'Aashirvaad Atta', brand: 'ITC', variant: '5kg', qty: 9, unit: 'bags', price: 285, cost: 245, threshold: 5, color: colorFor('Aashirvaad Atta') },
  { id: 'd6', name: 'Sugar', brand: 'Loose', variant: 'per kilogram', qty: 22, unit: 'kg', price: 48, cost: 42, threshold: 10, color: colorFor('Sugar') },
  { id: 'd7', name: 'Fortune Sunflower Oil', brand: 'Fortune', variant: '1 litre', qty: 14, unit: 'bottles', price: 155, cost: 141, threshold: 8, color: colorFor('Fortune Sunflower Oil') },
]
const DEMO_TXS: Tx[] = [
  { id: 't1', type: 'Sale', item: 'Maggi Noodles', qty: '5', amount: 70, time: 'Today, 10:42 AM', status: 'Completed' },
  { id: 't2', type: 'Purchase', item: 'Sugar', qty: '10', amount: 420, time: 'Today, 9:15 AM', status: 'Completed' },
  { id: 't3', type: 'Sale', item: 'Tata Salt', qty: '2', amount: 60, time: 'Yesterday, 7:22 PM', status: 'Completed' },
]
const DEMO_SUMMARY: api.Summary = { todaySales: 130, todayPurchases: 420, inventoryValue: DEMO_PRODUCTS.reduce((a, p) => a + p.qty * p.cost, 0), lowStock: DEMO_PRODUCTS.filter(p => p.qty <= p.threshold).length }
const DEMO_MOVERS: Mover[] = [{ name: 'Maggi Noodles', qty: 41 }, { name: 'Parle-G', qty: 28 }, { name: 'Tata Salt', qty: 19 }]
const DEMO_SALES = [2100, 2850, 2380, 3200, 2930, 4050, 4250].map((v, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); return { d: d.toISOString().slice(0, 10), v } })
const DEMO_REMINDERS: api.Reminder[] = [{ id: 'r1', text: 'Check supplier prices', dueAt: new Date(Date.now() + 86400000).toISOString(), frequency: 'WEEKLY', completedAt: null }]
const DEMO_SHOP: api.Shop = { id: 'shop-demo', name: 'Kumar Store', currency: 'INR', ownerName: 'Arjun Kumar', ownerEmail: 'demo@dukaanmitra.in' }

function toLocalProduct(p: api.Product): Product {
  return { id: p.id, name: p.name, brand: p.brand ?? '', variant: p.variant ?? '', qty: Number(p.inventory?.quantityBase ?? 0), unit: p.baseUnit.toLowerCase(), price: Number(p.sellingPrice ?? 0), cost: Number(p.purchaseCost ?? 0), threshold: Number(p.lowStockThreshold ?? 0), color: colorFor(p.name) }
}
function toTx(t: api.TxRecord): Tx {
  const items = t.sale?.items ?? t.purchase?.items ?? []
  const first = items[0]
  const type = t.type === 'SALE' ? 'Sale' : t.type === 'PURCHASE' ? 'Purchase' : t.type === 'ADJUSTMENT' ? 'Adjustment' : 'Reversal'
  return {
    id: t.id, type,
    item: first?.product.name ?? t.note ?? '—',
    qty: first ? `${Number(first.quantityBase)}` : '—',
    amount: Number(t.amount ?? 0),
    time: new Date(t.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
    status: t.type === 'REVERSAL' ? 'Reversed' : 'Completed',
  }
}

type Modal = null | { type: 'product'; product?: Product } | { type: 'reminder' } | { type: 'help' }

export default function App() {
  const [token, setToken] = useState<string | null>(api.getToken())
  const [page, setPage] = useState('Overview')
  const [products, setProducts] = useState<Product[]>([])
  const [summary, setSummary] = useState<api.Summary | null>(null)
  const [movers, setMovers] = useState<Mover[]>([])
  const [salesSeries, setSalesSeries] = useState<{ d: string; v: number }[]>([])
  const [txs, setTxs] = useState<Tx[]>([])
  const [reminders, setReminders] = useState<api.Reminder[]>([])
  const [shop, setShop] = useState<api.Shop | null>(null)
  const [chats, setChats] = useState<Chat[]>([{ role: 'ai', text: 'Namaste! I’m ready to help with your shop. You can speak or type a request.', tag: 'READY' }])
  const [input, setInput] = useState('')
  const [state, setState] = useState<'idle' | 'listening' | 'processing' | 'done'>('idle')
  const [mobileNav, setMobileNav] = useState(false)
  const [search, setSearch] = useState('')
  const [invSearch, setInvSearch] = useState('')
  const [stockFilter, setStockFilter] = useState<'all' | 'low'>('all')
  const [modal, setModal] = useState<Modal>(null)
  const [toast, setToast] = useState('')
  const recorder = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])

  const notify = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 3200) }

  const loadAll = async () => {
    if (!api.getToken()) return
    if (token === api.DEMO_TOKEN) { setProducts(DEMO_PRODUCTS); setSummary(DEMO_SUMMARY); setMovers(DEMO_MOVERS); setSalesSeries(DEMO_SALES); setTxs(DEMO_TXS); setReminders(DEMO_REMINDERS); setShop(DEMO_SHOP); return }
    try {
      const [p, s, m, sl, t, r, sh] = await Promise.all([
        api.listProducts(), api.getSummary(), api.getTopMovers(), api.getSales('week'), api.getTransactions(), api.listReminders(), api.getShop(),
      ])
      setProducts(p.map(toLocalProduct)); setSummary(s); setMovers(m.top.map(x => ({ name: x.name, qty: x.qty })))
      setSalesSeries(sl.series); setTxs(t.map(toTx)); setReminders(r); setShop(sh)
    } catch (e) { notify(e instanceof Error ? e.message : 'Failed to load shop data.') }
  }

  useEffect(() => { if (token) void loadAll() }, [token])

  const low = useMemo(() => products.filter(p => p.qty <= p.threshold), [products])
  const todaySales = summary?.todaySales ?? 0
  const inventoryValue = summary?.inventoryValue ?? products.reduce((a, p) => a + p.qty * p.cost, 0)

  const say = (text: string) => { window.speechSynthesis?.cancel(); window.speechSynthesis?.speak(new SpeechSynthesisUtterance(text)) }
  const respond = (text: string, tag = 'COMPLETE') => { setState('done'); setChats(c => [...c, { role: 'ai', text, tag }]); say(text); setTimeout(() => setState('idle'), 1100) }

  const runDemo = (raw: string) => {
    const q = raw.toLowerCase(); const num = Number(q.match(/\b(\d+(?:\.\d+)?)\b/)?.[1] || 1)
    const product = products.find(p => q.includes(p.name.toLowerCase()) || q.includes(p.brand.toLowerCase()))
    const isSale = /sold|sale|give/.test(q), isPurchase = /add|purchase|bought|restock|stock/.test(q)
    if (/low stock|running low/.test(q)) { respond(low.length ? `Low stock: ${low.map(p => p.name).join(', ')}.` : 'Everything is healthy.', 'INSIGHT'); return }
    if (/sales|earn|revenue/.test(q)) { respond(`Today's recorded sales are ${money(summary?.todaySales ?? 0)}.`, 'DEMO DATA'); return }
    if (product && /how much|left|have|stock/.test(q) && !isSale && !isPurchase) { respond(`${product.name}: ${product.qty} ${product.unit} in stock.`, 'DEMO DATA'); return }
    if (product && isSale) { if (product.qty < num) { respond(`Only ${product.qty} ${product.unit} of ${product.name} available.`, 'STOCK CHECK'); return } setProducts(ps => ps.map(p => p.id === product.id ? { ...p, qty: p.qty - num } : p)); setTxs(t => [{ id: crypto.randomUUID(), type: 'Sale', item: product.name, qty: String(num), amount: product.price * num, time: 'Today, just now', status: 'Completed' }, ...t]); respond(`Sold ${num} ${product.unit} of ${product.name}. ${product.qty - num} remain.`); return }
    if (product && isPurchase) { setProducts(ps => ps.map(p => p.id === product.id ? { ...p, qty: p.qty + num } : p)); setTxs(t => [{ id: crypto.randomUUID(), type: 'Purchase', item: product.name, qty: String(num), amount: product.cost * num, time: 'Today, just now', status: 'Completed' }, ...t]); respond(`Added ${num} ${product.unit} of ${product.name}.`); return }
    respond('Try “Sell 2 packs of Maggi” or “Add 10 kg sugar”.', 'TRY AGAIN')
  }

  const runCommand = async (raw: string) => {
    if (token === api.DEMO_TOKEN) { runDemo(raw); return }
    setState('processing')
    try {
      const { command } = await interpret(raw)
      const result = await execute(command, crypto.randomUUID()) as { message?: string }
      await loadAll()
      respond(result?.message ?? 'Done.', 'LIVE DATA')
    } catch (e) { respond(e instanceof Error ? e.message : 'I could not complete that request.', 'ERROR') }
  }

  const handleCommand = (raw: string) => {
    const command = raw.trim(); if (!command) return
    setChats(c => [...c, { role: 'user', text: command }]); setInput('')
    void runCommand(command)
  }

  const mic = async () => {
    if (state === 'listening') { recorder.current?.stop(); return }
    if (!navigator.mediaDevices?.getUserMedia) { respond('Microphone recording is not available in this browser. You can type your request below.', 'VOICE UNAVAILABLE'); return }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); chunks.current = []
      const r = new MediaRecorder(stream); recorder.current = r
      r.ondataavailable = e => chunks.current.push(e.data)
      r.onstop = async () => {
        stream.getTracks().forEach(t => t.stop()); setState('processing')
        if (token === api.DEMO_TOKEN) { respond('Voice transcription needs the backend. Type a request in this temporary demo.', 'DEMO MODE'); return }
        try {
          const blob = new Blob(chunks.current, { type: 'audio/webm' })
          const { transcript } = await uploadRecording(blob, token!)
          setChats(c => [...c, { role: 'user', text: transcript }])
          const { command } = await interpret(transcript)
          const result = await execute(command, crypto.randomUUID()) as { message?: string }
          await loadAll(); respond(result?.message ?? 'Done.', 'LIVE DATA')
        } catch (e) { respond(e instanceof Error ? e.message : 'Voice processing failed.', 'ERROR') }
      }
      r.start(); setState('listening')
    } catch { respond('Microphone permission was not granted. You can still type a request.', 'VOICE UNAVAILABLE') }
  }

  const saveProduct = async (input: api.ProductInput, id?: string) => {
    if (token === api.DEMO_TOKEN) {
      if (id) setProducts(ps => ps.map(p => p.id === id ? { ...p, name: input.name, brand: input.brand ?? '', variant: input.variant ?? '', qty: input.quantityBase ?? p.qty, price: input.sellingPrice ?? p.price, cost: input.purchaseCost ?? p.cost, threshold: input.lowStockThreshold ?? p.threshold } : p))
      else setProducts(ps => [...ps, { id: crypto.randomUUID(), name: input.name, brand: input.brand ?? '', variant: input.variant ?? '', qty: input.quantityBase ?? 0, unit: input.baseUnit.toLowerCase(), price: input.sellingPrice ?? 0, cost: input.purchaseCost ?? 0, threshold: input.lowStockThreshold ?? 0, color: colorFor(input.name) }])
      setModal(null); notify(id ? 'Product updated.' : 'Product added.'); return
    }
    try { if (id) await api.updateProduct(id, input); else await api.createProduct(input); await loadAll(); setModal(null); notify(id ? 'Product updated.' : 'Product added.') }
    catch (e) { notify(e instanceof Error ? e.message : 'Could not save product.') }
  }
  const removeProduct = async (p: Product) => {
    if (!confirm(`Delete ${p.name}? This cannot be undone.`)) return
    if (token === api.DEMO_TOKEN) { setProducts(ps => ps.filter(x => x.id !== p.id)); notify(`${p.name} deleted.`); return }
    try { await api.deleteProduct(p.id); await loadAll(); notify(`${p.name} deleted.`) } catch (e) { notify(e instanceof Error ? e.message : 'Delete failed.') }
  }
  const addReminder = async (text: string, dueAt: string, frequency: 'ONCE' | 'DAILY' | 'WEEKLY') => {
    if (token === api.DEMO_TOKEN) { setReminders(r => [...r, { id: crypto.randomUUID(), text, dueAt, frequency, completedAt: null }]); setModal(null); notify('Reminder created.'); return }
    try { await api.createReminder(text, dueAt, frequency); await loadAll(); setModal(null); notify('Reminder created.') } catch (e) { notify(e instanceof Error ? e.message : 'Could not create reminder.') }
  }
  const toggleReminder = async (r: api.Reminder) => {
    if (token === api.DEMO_TOKEN) { setReminders(rs => rs.map(x => x.id === r.id ? { ...x, completedAt: x.completedAt ? null : new Date().toISOString() } : x)); return }
    try { await api.updateReminder(r.id, { completed: !r.completedAt }); await loadAll() } catch (e) { notify(e instanceof Error ? e.message : 'Update failed.') }
  }
  const removeReminder = async (r: api.Reminder) => {
    if (!confirm('Delete this reminder?')) return
    if (token === api.DEMO_TOKEN) { setReminders(rs => rs.filter(x => x.id !== r.id)); notify('Reminder deleted.'); return }
    try { await api.deleteReminder(r.id); await loadAll(); notify('Reminder deleted.') } catch (e) { notify(e instanceof Error ? e.message : 'Delete failed.') }
  }

  if (!token) return <Login onAuthed={t => { api.setToken(t); setToken(t) }} />

  const filtered = products.filter(p => {
    const q = invSearch.toLowerCase()
    const matches = !q || p.name.toLowerCase().includes(q) || p.brand.toLowerCase().includes(q)
    return matches && (stockFilter === 'all' || p.qty <= p.threshold)
  })

  const content =
    page === 'Overview' ? <Overview products={products} todaySales={todaySales} purchasesToday={summary?.todayPurchases ?? 0} inventoryValue={inventoryValue} low={low} series={salesSeries} onVoice={() => setPage('Voice Assistant')} onInventory={() => setPage('Inventory')} onAlerts={() => setPage('Alerts')} onAnalytics={() => setPage('Analytics')} /> :
    page === 'Voice Assistant' ? <Voice chats={chats} state={state} input={input} setInput={setInput} submit={handleCommand} mic={mic} say={say} /> :
    page === 'Inventory' ? <Inventory products={filtered} total={products.length} search={invSearch} setSearch={setInvSearch} filter={stockFilter} setFilter={setStockFilter} onAdd={() => setModal({ type: 'product' })} onEdit={p => setModal({ type: 'product', product: p })} onDelete={removeProduct} onVoice={() => setPage('Voice Assistant')} /> :
    page === 'Transactions' ? <Transactions txs={txs} onVoice={() => setPage('Voice Assistant')} /> :
    page === 'Analytics' ? <Analytics series={salesSeries} total={salesSeries.reduce((a, x) => a + x.v, 0)} movers={movers} onVoice={() => setPage('Voice Assistant')} /> :
    page === 'Alerts' ? <Alerts low={low} reminders={reminders} onVoice={() => setPage('Voice Assistant')} onCreate={() => setModal({ type: 'reminder' })} onToggle={toggleReminder} onDelete={removeReminder} /> :
    <SettingsPage shop={shop} onSave={async patch => { if (token === api.DEMO_TOKEN) { setShop(s => ({ ...(s ?? DEMO_SHOP), ...patch })); notify('Settings saved.'); return } try { setShop(await api.updateShop(patch)); notify('Settings saved.') } catch (e) { notify(e instanceof Error ? e.message : 'Save failed.') } }} onHelp={() => setModal({ type: 'help' })} onLogout={() => { api.logout(); setToken(null) }} />

  return (
    <div className="app">
      <aside className={mobileNav ? 'sidebar open' : 'sidebar'}>
        <div className="brand"><div className="brandmark"><Sparkles size={18} /></div><span>Dukaan<span>Mitra</span></span></div>
        <div className="shop"><div className="shop-avatar">{(shop?.name ?? 'S').slice(0, 2).toUpperCase()}</div><div><b>{shop?.name ?? 'My Store'}</b><small>{shop?.currency ?? 'INR'}</small></div><ChevronRight size={16} /></div>
        <nav>{nav.map(([n, I]) => <button key={n} className={page === n ? 'active' : ''} onClick={() => { setPage(n); setMobileNav(false) }}><I size={19} />{n}{n === 'Alerts' && low.length > 0 && <em>{low.length}</em>}</button>)}</nav>
        <div className="demo-note"><span><Zap size={15} /> {token === api.DEMO_TOKEN ? 'TEMP DEMO' : 'LIVE CONNECTED'}</span><p>{token === api.DEMO_TOKEN ? 'Temporary local sample data. Sign in with a real account for live sync.' : 'Your shop data is synced with the secure backend.'}</p></div>
        <div className="profile"><div className="profile-dot">{(shop?.ownerName ?? 'A')[0]}</div><div><b>{shop?.ownerName ?? 'Owner'}</b><small>Shop owner</small></div><button className="icon" title="Sign out" onClick={() => { api.logout(); setToken(null) }}><LogOut size={18} /></button></div>
      </aside>
      <main>
        <header>
          <button className="icon mobile-only" onClick={() => setMobileNav(!mobileNav)}><Menu /></button>
          <div><p className="eyebrow">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase()}</p><h1>{page}</h1></div>
          <div className="header-actions">
            <div className="search"><Search size={17} /><input placeholder="Search products" value={search} onChange={e => { setSearch(e.target.value); if (e.target.value) setPage('Inventory') }} /></div>
            <button className="icon" title="Alerts" onClick={() => setPage('Alerts')}><Bell size={19} />{low.length > 0 && <i />}</button>
            <button className="help" onClick={() => setModal({ type: 'help' })}><CircleHelp size={18} /> Help</button>
          </div>
        </header>
        {content}
      </main>
      {toast && <div style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', background: '#1f2937', color: '#fff', padding: '10px 18px', borderRadius: 10, fontSize: 14, zIndex: 100, boxShadow: '0 8px 30px rgba(0,0,0,.25)' }}>{toast}</div>}
      {modal?.type === 'product' && <ProductForm product={modal.product} onClose={() => setModal(null)} onSave={saveProduct} />}
      {modal?.type === 'reminder' && <ReminderForm onClose={() => setModal(null)} onSave={addReminder} />}
      {modal?.type === 'help' && <HelpDialog onClose={() => setModal(null)} />}
    </div>
  )
}

function Metric({ label, value, delta, icon, shade }: { label: string; value: string; delta: string; icon: any; shade: string }) {
  return <article className={'metric ' + shade}><div className="metric-icon">{icon}</div><p>{label}</p><h3>{value}</h3><small>{delta}</small></article>
}

function Overview({ products, todaySales, purchasesToday, inventoryValue, low, series, onVoice, onInventory, onAlerts, onAnalytics }: { products: Product[]; todaySales: number; purchasesToday: number; inventoryValue: number; low: Product[]; series: { d: string; v: number }[]; onVoice: () => void; onInventory: () => void; onAlerts: () => void; onAnalytics: () => void }) {
  const chart = series.map(s => ({ d: new Date(s.d).toLocaleDateString('en-IN', { weekday: 'short' }), v: s.v }))
  const weekTotal = series.reduce((a, x) => a + x.v, 0)
  return <div className="page overview">
    <section className="hero"><div><span className="pill"><Sparkles size={14} /> AI BUSINESS ASSISTANT</span><h2>Your shop at a glance <span>✦</span></h2><p>Ask anything about your business in your own language.</p></div><button className="speak" onClick={onVoice}><Mic size={19} /> Speak to DukaanMitra <ArrowUpRight size={18} /></button><div className="hero-orb"></div></section>
    <section className="metrics">
      <Metric label="TODAY’S SALES" value={money(todaySales)} delta="Recorded today" icon={<TrendingUp />} shade="mint" />
      <Metric label="PURCHASES TODAY" value={money(purchasesToday)} delta="Recorded today" icon={<PackagePlus />} shade="violet" />
      <Metric label="INVENTORY VALUE" value={money(inventoryValue)} delta="At cost price" icon={<Box />} shade="orange" />
      <Metric label="LOW STOCK" value={String(low.length)} delta="Needs attention" icon={<AlertTriangle />} shade="rose" />
    </section>
    <section className="grid">
      <article className="card sales-card">
        <div className="card-title"><div><p>SALES PERFORMANCE</p><h3>This week’s revenue</h3></div><button onClick={onAnalytics}>Details <ChevronRight size={15} /></button></div>
        <div className="chart-total">{money(weekTotal)} <span><TrendingUp size={14} /> Live</span></div>
        <div className="chart"><ResponsiveContainer width="100%" height={215}><AreaChart data={chart}><defs><linearGradient id="fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#5a75f6" stopOpacity=".3" /><stop offset="1" stopColor="#5a75f6" stopOpacity="0" /></linearGradient></defs><XAxis dataKey="d" axisLine={false} tickLine={false} /><YAxis hide /><Tooltip formatter={(v) => money(Number(v))} /><Area type="monotone" dataKey="v" stroke="#5873ed" strokeWidth={3} fill="url(#fill)" /></AreaChart></ResponsiveContainer></div>
      </article>
      <article className="card alert-card">
        <div className="card-title"><div><p>NEEDS ATTENTION</p><h3>Low stock</h3></div><button onClick={onAlerts}>View all <ChevronRight size={15} /></button></div>
        {low.length === 0 ? <p style={{ color: '#889', padding: 12 }}>Everything is above its reorder level.</p> : low.slice(0, 3).map(p => <div className="low-row" key={p.id}><div className="prod-icon" style={{ background: p.color }}>{p.name[0]}</div><div><b>{p.name}</b><small>{p.qty} {p.unit} left · reorder at {p.threshold}</small></div></div>)}
        <button className="primary" style={{ marginTop: 12 }} onClick={onInventory}><Box size={16} /> Open inventory</button>
      </article>
    </section>
  </div>
}

function Voice({ chats, state, input, setInput, submit, mic, say }: { chats: Chat[]; state: string; input: string; setInput: (x: string) => void; submit: (x: string) => void; mic: () => void; say: (x: string) => void }) {
  const latest = chats[chats.length - 1]
  const multiplier = state === 'listening' ? 42 : 12
  return <div className="page voice-page">
    <section className="voice-top"><div><span className="pill"><span className="status-dot"></span> ASSISTANT ONLINE</span><h2>Talk to your shop</h2><p>Speak naturally in English or Hinglish. I’ll handle the details.</p></div><div className="voice-cap"><Volume2 size={18} /><span>Hindi & English ready</span></div></section>
    <section className={'voice-stage ' + state}>
      <div className="ambient a1" /><div className="ambient a2" />
      <div className="wave">{Array.from({ length: 31 }, (_, i) => <i key={i} style={{ height: `${14 + Math.abs(Math.sin(i * 1.75)) * multiplier}px` }} />)}</div>
      <motion.button aria-label="Start voice recording" className="mic-button" onClick={mic} animate={{ scale: state === 'listening' ? [1, 1.07, 1] : 1, rotate: state === 'processing' ? 360 : 0 }} transition={{ duration: state === 'processing' ? 1 : 1.4, repeat: state === 'processing' || state === 'listening' ? Infinity : 0, ease: 'easeInOut' }}>{state === 'listening' ? <MicOff size={38} /> : state === 'processing' ? <Sparkles size={34} /> : <Mic size={38} />}</motion.button>
      <h3>{state === 'listening' ? 'Listening… tap to finish' : state === 'processing' ? 'Understanding your request…' : state === 'done' ? 'Done!' : 'Tap to speak'}</h3>
      <p>{state === 'listening' ? 'I’m recording securely on this device.' : state === 'processing' ? 'Checking your command against shop records.' : 'Try “I sold 3 Maggi packs”'}</p>
      {state === 'listening' && <button className="cancel" onClick={mic}><X size={15} /> Cancel recording</button>}
      <form className="command-input" onSubmit={e => { e.preventDefault(); submit(input) }}><input placeholder="Or type a request, e.g. add 10 kg sugar" value={input} onChange={e => setInput(e.target.value)} /><button className="primary" type="submit">Send</button></form>
    </section>
    <section className="conversation">
      <div className="conversation-title"><div><p>CONVERSATION</p><h3>Today’s assistant activity</h3></div><button onClick={() => say(latest?.text || '')}><Play size={14} /> Replay last response</button></div>
      <div className="messages">{chats.slice(-5).map((c, i) => <div className={'message ' + c.role} key={i}>{c.tag && <span className="pill">{c.tag}</span>}<p>{c.text}</p></div>)}</div>
    </section>
  </div>
}

function Inventory({ products, total, search, setSearch, filter, setFilter, onAdd, onEdit, onDelete, onVoice }: { products: Product[]; total: number; search: string; setSearch: (x: string) => void; filter: 'all' | 'low'; setFilter: (x: 'all' | 'low') => void; onAdd: () => void; onEdit: (p: Product) => void; onDelete: (p: Product) => void; onVoice: () => void }) {
  return <div className="page standard">
    <div className="page-intro"><div><span className="pill"><Box size={14} /> LIVE INVENTORY</span><h2>Know what’s on your shelves</h2><p>{total} products tracked in real time.</p></div><button className="primary" onClick={onVoice}><Mic size={17} /> Update by voice</button></div>
    <div className="toolbar">
      <div className="filter"><Search size={17} /><input placeholder="Search products" value={search} onChange={e => setSearch(e.target.value)} /></div>
      <button onClick={onAdd}><Plus size={16} /> Add product</button>
      <button onClick={() => setFilter(filter === 'all' ? 'low' : 'all')}>{filter === 'all' ? 'All stock' : 'Low stock only'} <ChevronRight size={15} /></button>
    </div>
    <div className="table-card"><table><thead><tr><th>PRODUCT</th><th>IN STOCK</th><th>SELLING PRICE</th><th>COST PRICE</th><th>STATUS</th><th></th></tr></thead>
      <tbody>{products.map(p => <tr key={p.id}>
        <td><div className="item-cell"><div className="prod-icon" style={{ background: p.color }}>{p.name[0]}</div><div><b>{p.name}</b><small>{p.brand || '—'} · {p.variant || p.unit}</small></div></div></td>
        <td><b>{p.qty} {p.unit}</b></td><td>{money(p.price)}</td><td>{money(p.cost)}</td>
        <td><span className={p.qty <= p.threshold ? 'badge low' : 'badge good'}>{p.qty <= p.threshold ? 'Low stock' : 'Healthy'}</span></td>
        <td><div style={{ display: 'flex', gap: 6 }}><button className="row-more" title="Edit" onClick={() => onEdit(p)}><Pencil size={16} /></button><button className="row-more" title="Delete" onClick={() => onDelete(p)}><Trash2 size={16} /></button></div></td>
      </tr>)}</tbody>
    </table>{products.length === 0 && <p style={{ padding: 16, color: '#889' }}>No products match this view.</p>}</div>
  </div>
}

function Transactions({ txs, onVoice }: { txs: Tx[]; onVoice: () => void }) {
  return <div className="page standard">
    <div className="page-intro"><div><span className="pill"><ReceiptText size={14} /> AUDIT TRAIL</span><h2>Every change, clearly recorded</h2><p>Sales, purchases, and corrections stay traceable.</p></div><button className="primary" onClick={onVoice}><Mic size={17} /> Record transaction</button></div>
    <div className="summary-row">
      <Metric label="SALES" value={money(txs.filter(t => t.type === 'Sale').reduce((a, t) => a + t.amount, 0))} delta="All recorded" icon={<TrendingUp />} shade="mint" />
      <Metric label="PURCHASES" value={money(txs.filter(t => t.type === 'Purchase').reduce((a, t) => a + t.amount, 0))} delta="All recorded" icon={<PackagePlus />} shade="violet" />
      <Metric label="TRANSACTIONS" value={String(txs.length)} delta="All records" icon={<ReceiptText />} shade="orange" />
    </div>
    <div className="table-card"><table><thead><tr><th>TYPE</th><th>PRODUCT</th><th>QUANTITY</th><th>AMOUNT</th><th>WHEN</th><th>STATUS</th></tr></thead>
      <tbody>{txs.map(t => <tr key={t.id}><td><span className={'type ' + t.type.toLowerCase()}>{t.type}</span></td><td><b>{t.item}</b></td><td>{t.qty}</td><td>{money(t.amount)}</td><td>{t.time}</td><td><span className="badge good">{t.status}</span></td></tr>)}</tbody>
    </table>{txs.length === 0 && <p style={{ padding: 16, color: '#889' }}>No transactions yet. Record a sale or purchase by voice.</p>}</div>
  </div>
}

function Analytics({ series, total, movers, onVoice }: { series: { d: string; v: number }[]; total: number; movers: Mover[]; onVoice: () => void }) {
  const chart = series.map(s => ({ d: new Date(s.d).toLocaleDateString('en-IN', { weekday: 'short' }), v: s.v }))
  return <div className="page standard">
    <div className="page-intro"><div><span className="pill"><TrendingUp size={14} /> BUSINESS INSIGHTS</span><h2>See what’s moving your shop</h2><p>Based only on recorded sales and purchase data.</p></div><button className="primary" onClick={onVoice}><Mic size={17} /> Ask an insight</button></div>
    <div className="analytics-grid">
      <article className="card revenue"><div className="card-title"><div><p>REVENUE TREND</p><h3>Weekly sales</h3></div><b>{money(total)}</b></div><ResponsiveContainer width="100%" height={260}><BarChart data={chart}><CartesianGrid vertical={false} stroke="#eef0f5" /><XAxis dataKey="d" axisLine={false} tickLine={false} /><YAxis hide /><Tooltip formatter={(v) => money(Number(v))} /><Bar dataKey="v" fill="#627be9" radius={[7, 7, 0, 0]} /></BarChart></ResponsiveContainer></article>
      <article className="card top-products"><p>BEST SELLERS</p><h3>Top products this week</h3>{movers.length === 0 ? <p style={{ color: '#889' }}>No sales recorded this week yet.</p> : movers.map((x, i) => <div className="rank" key={x.name}><span>{i + 1}</span><div className="prod-icon" style={{ background: colorFor(x.name) }}>{x.name[0]}</div><b>{x.name}</b><small>{Number(x.qty.toFixed(2))} sold</small></div>)}</article>
    </div>
  </div>
}

function Alerts({ low, reminders, onVoice, onCreate, onToggle, onDelete }: { low: Product[]; reminders: api.Reminder[]; onVoice: () => void; onCreate: () => void; onToggle: (r: api.Reminder) => void; onDelete: (r: api.Reminder) => void }) {
  return <div className="page standard">
    <div className="page-intro"><div><span className="pill"><Bell size={14} /> STAY AHEAD</span><h2>Important shop alerts</h2><p>Low-stock warnings and your reminders, all in one place.</p></div><button className="primary" onClick={onCreate}><Plus size={17} /> Create reminder</button></div>
    <div className="alerts-list">
      {low.map(p => <article className="alert-item" key={p.id}><div className="alert-symbol"><AlertTriangle /></div><div><span className="badge low">LOW STOCK</span><h3>{p.name} needs a reorder</h3><p>Only {p.qty} {p.unit} remain. Your reorder level is {p.threshold}.</p></div><button onClick={onVoice}>Restock by voice <Mic size={15} /></button></article>)}
      {reminders.map(r => <article className="alert-item reminder" key={r.id}><div className="alert-symbol"><Calendar /></div><div><span className={r.completedAt ? 'badge good' : 'badge low'}>{r.completedAt ? 'DONE' : 'REMINDER'}</span><h3>{r.text}</h3><p>Due {new Date(r.dueAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} · {r.frequency}</p></div><div style={{ display: 'flex', gap: 6 }}><button onClick={() => onToggle(r)}>{r.completedAt ? <Check size={15} /> : 'Complete'}</button><button className="row-more" onClick={() => onDelete(r)}><Trash2 size={16} /></button></div></article>)}
      {low.length === 0 && reminders.length === 0 && <p style={{ color: '#889' }}>Nothing needs attention right now.</p>}
    </div>
  </div>
}

function SettingsPage({ shop, onSave, onHelp, onLogout }: { shop: api.Shop | null; onSave: (patch: { name?: string; currency?: string; ownerName?: string }) => void; onHelp: () => void; onLogout: () => void }) {
  const [name, setName] = useState(shop?.name ?? '')
  const [owner, setOwner] = useState(shop?.ownerName ?? '')
  const [currency, setCurrency] = useState(shop?.currency ?? 'INR')
  const [lang, setLang] = useState(localStorage.getItem('dm_lang') ?? 'English & Hindi (Hinglish)')
  const [voice, setVoice] = useState(localStorage.getItem('dm_voice') ?? 'On — browser voice')
  useEffect(() => { setName(shop?.name ?? ''); setOwner(shop?.ownerName ?? ''); setCurrency(shop?.currency ?? 'INR') }, [shop])
  return <div className="page standard">
    <div className="page-intro"><div><span className="pill"><Settings size={14} /> PREFERENCES</span><h2>Make DukaanMitra yours</h2><p>Your shop details and assistant preferences.</p></div></div>
    <div className="settings-grid">
      <article className="setting-card"><h3>Voice & language</h3>
        <label>Assistant language<select value={lang} onChange={e => { setLang(e.target.value); localStorage.setItem('dm_lang', e.target.value) }}><option>English & Hindi (Hinglish)</option><option>Hindi</option><option>English</option></select></label>
        <label>Voice response<select value={voice} onChange={e => { setVoice(e.target.value); localStorage.setItem('dm_voice', e.target.value) }}><option>On — browser voice</option><option>Off</option></select></label>
      </article>
      <article className="setting-card"><h3>Shop profile</h3>
        <label>Shop name<input value={name} onChange={e => setName(e.target.value)} /></label>
        <label>Owner name<input value={owner} onChange={e => setOwner(e.target.value)} /></label>
        <label>Currency<select value={currency} onChange={e => setCurrency(e.target.value)}><option value="INR">Indian Rupee (₹)</option><option value="USD">US Dollar ($)</option></select></label>
        <button className="primary" style={{ marginTop: 10 }} onClick={() => onSave({ name, ownerName: owner, currency })}>Save changes</button>
      </article>
      <article className="setting-card"><h3>Account</h3>
        <div className="api-status"><span></span><div><b>Connected to backend</b><p>{shop?.ownerEmail ?? ''}</p></div></div>
        <button className="primary" style={{ marginTop: 10 }} onClick={onHelp}>View setup guide</button>
        <button style={{ marginTop: 10 }} onClick={onLogout}><LogOut size={15} /> Sign out</button>
      </article>
    </div>
  </div>
}

function ModalShell({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(20,24,40,.45)', display: 'grid', placeItems: 'center', zIndex: 90, padding: 20 }}>
    <form onClick={e => e.stopPropagation()} onSubmit={e => e.preventDefault()} style={{ background: '#fff', borderRadius: 16, padding: 24, width: 380, boxShadow: '0 20px 60px rgba(0,0,0,.25)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}><h3 style={{ margin: 0 }}>{title}</h3><button type="button" className="icon" onClick={onClose}><X size={18} /></button></div>
      {children}
    </form>
  </div>
}

function ProductForm({ product, onClose, onSave }: { product?: Product; onClose: () => void; onSave: (input: api.ProductInput, id?: string) => void }) {
  const [name, setName] = useState(product?.name ?? '')
  const [brand, setBrand] = useState(product?.brand ?? '')
  const [variant, setVariant] = useState(product?.variant ?? '')
  const [baseUnit, setBaseUnit] = useState('PIECE')
  const [qty, setQty] = useState(String(product?.qty ?? 0))
  const [price, setPrice] = useState(String(product?.price ?? 0))
  const [cost, setCost] = useState(String(product?.cost ?? 0))
  const [threshold, setThreshold] = useState(String(product?.threshold ?? 0))
  const field: React.CSSProperties = { display: 'block', fontSize: 13, color: '#445', marginBottom: 10 }
  const input: React.CSSProperties = { display: 'block', width: '100%', boxSizing: 'border-box', marginTop: 4, padding: '9px 11px', borderRadius: 9, border: '1px solid #dde2ee', fontSize: 14 }
  return <ModalShell title={product ? 'Edit product' : 'Add product'} onClose={onClose}>
    <label style={field}>Name<input style={input} value={name} onChange={e => setName(e.target.value)} /></label>
    <label style={field}>Brand<input style={input} value={brand} onChange={e => setBrand(e.target.value)} /></label>
    <label style={field}>Variant / size<input style={input} value={variant} onChange={e => setVariant(e.target.value)} /></label>
    <label style={field}>Base unit<select style={input} value={baseUnit} onChange={e => setBaseUnit(e.target.value)}>{['PIECE', 'PACKET', 'BOTTLE', 'BOX', 'GRAM', 'KILOGRAM', 'MILLILITRE', 'LITRE'].map(u => <option key={u}>{u}</option>)}</select></label>
    <label style={field}>Quantity<input style={input} type="number" value={qty} onChange={e => setQty(e.target.value)} /></label>
    <label style={field}>Selling price<input style={input} type="number" value={price} onChange={e => setPrice(e.target.value)} /></label>
    <label style={field}>Cost price<input style={input} type="number" value={cost} onChange={e => setCost(e.target.value)} /></label>
    <label style={field}>Low-stock threshold<input style={input} type="number" value={threshold} onChange={e => setThreshold(e.target.value)} /></label>
    <button type="button" className="primary" style={{ width: '100%', marginTop: 8 }} onClick={() => onSave({ name, brand: brand || undefined, variant: variant || undefined, baseUnit, quantityBase: Number(qty) || 0, sellingPrice: Number(price) || 0, purchaseCost: Number(cost) || 0, lowStockThreshold: Number(threshold) || 0 }, product?.id)}>{product ? 'Save changes' : 'Add product'}</button>
  </ModalShell>
}

function ReminderForm({ onClose, onSave }: { onClose: () => void; onSave: (text: string, dueAt: string, frequency: 'ONCE' | 'DAILY' | 'WEEKLY') => void }) {
  const [text, setText] = useState('')
  const [due, setDue] = useState(() => { const d = new Date(Date.now() + 3600000); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) })
  const [freq, setFreq] = useState<'ONCE' | 'DAILY' | 'WEEKLY'>('ONCE')
  const field: React.CSSProperties = { display: 'block', fontSize: 13, color: '#445', marginBottom: 10 }
  const input: React.CSSProperties = { display: 'block', width: '100%', boxSizing: 'border-box', marginTop: 4, padding: '9px 11px', borderRadius: 9, border: '1px solid #dde2ee', fontSize: 14 }
  return <ModalShell title="Create reminder" onClose={onClose}>
    <label style={field}>What to remember<input style={input} value={text} onChange={e => setText(e.target.value)} placeholder="Check supplier prices" /></label>
    <label style={field}>Due date & time<input style={input} type="datetime-local" value={due} onChange={e => setDue(e.target.value)} /></label>
    <label style={field}>Repeat<select style={input} value={freq} onChange={e => setFreq(e.target.value as any)}><option value="ONCE">Once</option><option value="DAILY">Daily</option><option value="WEEKLY">Weekly</option></select></label>
    <button type="button" className="primary" style={{ width: '100%', marginTop: 8 }} onClick={() => { if (text.trim()) onSave(text.trim(), new Date(due).toISOString(), freq) }}>Create reminder</button>
  </ModalShell>
}

function HelpDialog({ onClose }: { onClose: () => void }) {
  return <ModalShell title="How DukaanMitra works" onClose={onClose}>
    <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7, fontSize: 14, color: '#334' }}>
      <li>Speak or type commands like “Sell 2 kg rice” or “Add 50 packets of Parle-G”.</li>
      <li>The assistant transcribes, understands, and updates inventory securely.</li>
      <li>Manage products, view transactions, analytics, and low-stock alerts.</li>
      <li>Create reminders for reorders and supplier follow-ups.</li>
      <li>Requires a configured backend with OpenAI and a database.</li>
    </ul>
    <button type="button" className="primary" style={{ width: '100%', marginTop: 14 }} onClick={onClose}>Got it</button>
  </ModalShell>
}
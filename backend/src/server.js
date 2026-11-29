import express from 'express'
import cors from 'cors'
import { env, integrations, voice } from './config.js'
import { voiceRouter } from './routes/voice.js'
import { authRouter } from './routes/auth.js'
import { productsRouter } from './routes/products.js'
import { insightsRouter } from './routes/insights.js'
import { remindersRouter } from './routes/reminders.js'
import { shopRouter } from './routes/shop.js'
import { openaiClientReady } from './services/transcriber.js'
import { whisperConfigured } from './services/whisper.js'
const app = express()
const isLoopback = (origin) => {
  if (!origin) return true
  try { const h = new URL(origin).hostname; return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]' } catch { return false }
}
app.use(cors({ origin: (origin, cb) => cb(null, isLoopback(origin) || origin === (process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173')) }))
app.use(express.json({ limit: '1mb' }))
const health = () => ({ ok: true, integrations, voice: { provider: voice.provider, localConfigured: whisperConfigured(), openaiConfigured: integrations.openai && openaiClientReady() }, openai: { configured: integrations.openai, clientReady: openaiClientReady() }, transcription: (voice.provider === 'local' ? whisperConfigured() : integrations.openai && openaiClientReady()) ? 'ready' : 'not_configured' })
app.get('/health', (_req, res) => res.json(health()))
app.get('/api/health', (_req, res) => res.json(health()))
app.use('/api/auth', authRouter)
app.use('/api/products', productsRouter)
app.use('/api/insights', insightsRouter)
app.use('/api/reminders', remindersRouter)
app.use('/api/shop', shopRouter)
app.use('/api/voice', voiceRouter)
app.use((error, _req, res, _next) => { console.error(error); res.status(500).json({ error: error instanceof Error ? error.message : 'Unexpected server error.' }) })
app.listen(env.PORT, () => console.log(`DukaanMitra API listening on :${env.PORT}`))
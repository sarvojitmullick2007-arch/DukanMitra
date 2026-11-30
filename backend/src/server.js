import express from 'express'
import cors from 'cors'
import { env, integrations } from './config.js'
import { voiceRouter } from './routes/voice.js'
import { authRouter } from './routes/auth.js'
import { productsRouter } from './routes/products.js'
import { insightsRouter } from './routes/insights.js'
import { remindersRouter } from './routes/reminders.js'
import { shopRouter } from './routes/shop.js'
import { getProviderStatus } from './services/provider-status.js'
import { errorResponse } from './services/errors.js'
const app = express()
const isLoopback = (origin) => {
  if (!origin) return true
  try { const h = new URL(origin).hostname; return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]' } catch { return false }
}
const allowLoopback = process.env.NODE_ENV !== 'production'
app.use(cors({ origin: (origin, cb) => cb(null, (allowLoopback && isLoopback(origin)) || origin === (process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173')) }))
app.use(express.json({ limit: '1mb' }))
const health = async () => {
  const status = await getProviderStatus()
  return {
    ok: true,
    integrations,
    voice: { provider: status.provider, geminiConfigured: status.gemini.configured },
    gemini: status.gemini,
    transcription: status.available ? 'ready' : 'not_configured',
  }
}
app.get('/health', async (_req, res) => res.json(await health()))
app.get('/api/health', async (_req, res) => res.json(await health()))
app.use('/api/auth', authRouter)
app.use('/api/products', productsRouter)
app.use('/api/insights', insightsRouter)
app.use('/api/reminders', remindersRouter)
app.use('/api/shop', shopRouter)
app.use('/api/voice', voiceRouter)
app.use((error, _req, res, _next) => {
  const mapped = errorResponse(error)
  if (mapped) return res.status(mapped.status).json(mapped.body)
  console.error(error)
  res.status(500).json({ error: error instanceof Error ? error.message : 'Unexpected server error.' })
})
app.listen(env.PORT, () => console.log(`DukaanMitra API listening on :${env.PORT}`))
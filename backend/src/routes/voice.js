import { Router } from 'express'
import multer from 'multer'
import { integrations } from '../config.js'
import { prisma } from '../lib/prisma.js'
import { interpretCommand } from '../services/interpreter.js'
import { executeCommand } from '../services/business.js'
import { transcribe, openaiClientReady, mapOpenAiError, TRANSCRIPTION_MODEL } from '../services/transcriber.js'
import { requireAuth } from '../middleware/auth.js'

export const voiceRouter = Router()
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } })

voiceRouter.get('/status', (_req, res) => res.json({
  openai: { configured: integrations.openai, clientReady: openaiClientReady() },
  transcription: integrations.openai && openaiClientReady() ? 'ready' : 'not_configured',
  model: TRANSCRIPTION_MODEL,
  integrations,
}))

voiceRouter.post('/transcribe', requireAuth, upload.single('audio'), async (req, res, next) => {
  try {
    if (!integrations.openai) return res.status(503).json({ error: 'Voice transcription is unavailable until OPENAI_API_KEY is configured on the server.', code: 'config_missing' })
    if (!req.file || req.file.size < 100) return res.status(400).json({ error: 'The recording was empty or too short.', code: 'empty_audio' })
    let text
    try {
      text = await transcribe(req.file.buffer, req.file.originalname ?? 'recording.webm', req.file.mimetype)
    } catch (error) {
      const mapped = mapOpenAiError(error)
      return res.status(mapped.status).json({ error: mapped.message, code: mapped.code })
    }
    if (!text.trim()) return res.status(422).json({ error: 'No speech was detected in the recording. Please try again.', code: 'empty_transcript' })
    const interaction = await prisma.voiceInteraction.create({ data: { shopId: req.auth.shopId, transcript: text, status: 'TRANSCRIBED' } })
    res.json({ interactionId: interaction.id, transcript: text })
  } catch (error) { next(error) }
})

voiceRouter.post('/interpret', requireAuth, async (req, res, next) => {
  try {
    const text = String(req.body?.text ?? '').trim()
    if (!text) return res.status(400).json({ error: 'A transcript is required.', code: 'empty_transcript' })
    let command
    try {
      command = await interpretCommand(text)
    } catch (error) {
      const mapped = mapOpenAiError(error)
      return res.status(mapped.status).json({ error: mapped.message, code: mapped.code })
    }
    res.json({ command })
  } catch (error) { next(error) }
})

voiceRouter.post('/execute', requireAuth, async (req, res, next) => {
  try {
    const command = req.body?.command
    const confirmed = req.body?.confirmed === true
    const key = req.header('idempotency-key')
    if (!key) return res.status(400).json({ error: 'An idempotency key is required.', code: 'missing_idempotency_key' })
    const result = await executeCommand(req.auth.shopId, command, key, confirmed)
    res.json(result)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Execution failed.'
    if (/insufficient stock/i.test(message)) return res.status(409).json({ error: message, code: 'insufficient_stock' })
    next(error)
  }
})
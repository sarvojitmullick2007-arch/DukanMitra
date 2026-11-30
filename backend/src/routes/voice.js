import { Router } from 'express'
import multer from 'multer'
import { prisma } from '../lib/prisma.js'
import { interpretText, processAudio, mapGeminiError } from '../services/gemini.js'
import { executeCommand } from '../services/business.js'
import { getProviderStatus } from '../services/provider-status.js'
import { AppError, errorResponse } from '../services/errors.js'
import { requireAuth } from '../middleware/auth.js'

export const voiceRouter = Router()
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } })

export function mapVoiceError(error) {
  if (error instanceof AppError) return { status: error.status, code: error.code, message: error.message }
  if (error?.status && error?.code) return { status: error.status, code: error.code, message: error.message }
  return mapGeminiError(error)
}

voiceRouter.get('/status', async (_req, res) => {
  const status = await getProviderStatus()
  res.json({ ...status, transcription: status.available ? 'ready' : 'not_configured' })
})

voiceRouter.post('/transcribe', requireAuth, upload.single('audio'), async (req, res, next) => {
  try {
    if (!req.file || req.file.size < 100) return res.status(400).json({ error: 'The recording was empty or too short.', code: 'empty_audio' })
    const status = await getProviderStatus()
    if (!status.available) {
      return res.status(503).json({ error: 'Voice processing is unavailable until GEMINI_API_KEY is configured on the server.', code: 'config_missing' })
    }
    let result
    try {
      result = await processAudio(req.file.buffer, req.file.originalname ?? 'recording.webm', req.file.mimetype)
    } catch (error) {
      const mapped = mapVoiceError(error)
      return res.status(mapped.status).json({ error: mapped.message, code: mapped.code })
    }
    const interaction = await prisma.voiceInteraction.create({ data: { shopId: req.auth.shopId, transcript: result.transcript, status: 'TRANSCRIBED' } })
    res.json({
      interactionId: interaction.id,
      transcript: result.transcript,
      original: result.original,
      language: result.language,
      task: result.task,
      provider: result.provider,
      command: result.command,
    })
  } catch (error) { next(error) }
})

voiceRouter.post('/interpret', requireAuth, async (req, res, next) => {
  try {
    const text = String(req.body?.text ?? '').trim()
    if (!text) return res.status(400).json({ error: 'A transcript is required.', code: 'empty_transcript' })
    let command
    try {
      command = await interpretText(text)
    } catch (error) {
      const mapped = mapVoiceError(error)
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
    const mapped = errorResponse(error)
    if (mapped) return res.status(mapped.status).json(mapped.body)
    const message = error instanceof Error ? error.message : 'Execution failed.'
    if (/insufficient stock/i.test(message)) return res.status(409).json({ error: message, code: 'insufficient_stock' })
    next(error)
  }
})
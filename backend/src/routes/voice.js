import { Router } from 'express'
import multer from 'multer'
import { integrations, voice } from '../config.js'
import { prisma } from '../lib/prisma.js'
import { interpretAuto } from '../services/interpreter.js'
import { executeCommand } from '../services/business.js'
import { transcribeAuto, openaiClientReady, mapOpenAiError, TRANSCRIPTION_MODEL } from '../services/transcriber.js'
import { whisperConfigured, whisperHealth } from '../services/whisper.js'
import { requireAuth } from '../middleware/auth.js'

export const voiceRouter = Router()
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } })

const LANGUAGES = ['auto', 'hi', 'en', 'bn', 'mr', 'ta', 'te', 'gu', 'kn', 'ml', 'pa']

async function providerStatus() {
  const configured = whisperConfigured()
  const localReady = configured && (await whisperHealth()).ok
  const openaiReady = integrations.openai && openaiClientReady()
  return {
    provider: voice.provider,
    available: voice.provider === 'local' ? localReady : openaiReady,
    openai: { configured: integrations.openai, clientReady: openaiClientReady(), fallbackEnabled: voice.openaiFallback },
    local: { configured, healthy: localReady, url: voice.whisperUrl, model: voice.whisperModel, languages: LANGUAGES, translate: voice.whisperTranslate },
    model: voice.provider === 'local' ? voice.whisperModel : TRANSCRIPTION_MODEL,
    integrations,
  }
}

function mapError(error) {
  if (error?.status && error?.code) return { status: error.status, code: error.code, message: error.message }
  return mapOpenAiError(error)
}

voiceRouter.get('/status', async (_req, res) => {
  const status = await providerStatus()
  res.json({ ...status, transcription: status.available ? 'ready' : 'not_configured' })
})

voiceRouter.post('/transcribe', requireAuth, upload.single('audio'), async (req, res, next) => {
  try {
    if (!req.file || req.file.size < 100) return res.status(400).json({ error: 'The recording was empty or too short.', code: 'empty_audio' })
    const status = await providerStatus()
    if (!status.available) {
      const code = voice.provider === 'local' ? 'local_unavailable' : 'config_missing'
      const message = voice.provider === 'local'
        ? 'The local speech service is unavailable. Start the whisper service.'
        : 'Voice transcription is unavailable until OPENAI_API_KEY is configured on the server.'
      return res.status(503).json({ error: message, code })
    }
    let result
    try {
      result = await transcribeAuto(req.file.buffer, req.file.originalname ?? 'recording.webm', req.file.mimetype)
    } catch (error) {
      const mapped = mapError(error)
      return res.status(mapped.status).json({ error: mapped.message, code: mapped.code })
    }
    const text = String(result.text ?? '').trim()
    if (!text) return res.status(422).json({ error: 'No speech was detected in the recording. Please try again.', code: 'empty_transcript' })
    const interaction = await prisma.voiceInteraction.create({ data: { shopId: req.auth.shopId, transcript: text, status: 'TRANSCRIBED' } })
    res.json({ interactionId: interaction.id, transcript: text, original: text, language: result.language, task: result.task, provider: result.provider })
  } catch (error) { next(error) }
})

voiceRouter.post('/interpret', requireAuth, async (req, res, next) => {
  try {
    const text = String(req.body?.text ?? '').trim()
    if (!text) return res.status(400).json({ error: 'A transcript is required.', code: 'empty_transcript' })
    let command
    try {
      command = await interpretAuto(text)
    } catch (error) {
      const mapped = mapError(error)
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
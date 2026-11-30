import { GoogleGenAI } from '@google/genai'
import { env, integrations, voice } from '../config.js'
import { commandSchema } from '../types.js'

const commandJsonSchema = {
  type: 'object',
  properties: {
    intent: {
      type: 'string',
      enum: ['record_sale', 'record_purchase', 'add_inventory', 'remove_inventory', 'inventory_query', 'sales_query', 'purchases_query', 'low_stock_query', 'top_product_query', 'slow_movers_query', 'create_reminder', 'undo_transaction', 'unknown'],
    },
    product: { type: 'string' },
    brand: { type: 'string' },
    variant: { type: 'string' },
    quantity: { type: 'number' },
    unit: { type: 'string', enum: ['PIECE', 'PACKET', 'BOTTLE', 'BOX', 'GRAM', 'KILOGRAM', 'MILLILITRE', 'LITRE'] },
    price: { type: 'number' },
    period: { type: 'string', enum: ['today', 'yesterday', 'week', 'month'] },
    requiresConfirmation: { type: 'boolean' },
    confidence: { type: 'number' },
    missing: { type: 'array', items: { type: 'string' } },
  },
  required: ['intent', 'requiresConfirmation', 'confidence', 'missing'],
  additionalProperties: false,
}

const audioJsonSchema = {
  type: 'object',
  properties: {
    detectedLanguage: { type: 'string' },
    originalTranscript: { type: 'string' },
    englishTranslation: { type: 'string' },
    command: commandJsonSchema,
  },
  required: ['detectedLanguage', 'originalTranscript', 'englishTranslation', 'command'],
  additionalProperties: false,
}

const textJsonSchema = {
  type: 'object',
  properties: { command: commandJsonSchema },
  required: ['command'],
  additionalProperties: false,
}

const system = `You are the command-understanding layer for DukaanMitra, an Indian retailer assistant.
Transcribe speech exactly as spoken in the original language. If the original language is not English, translate the meaning into natural English.
Map the request to one retail command. Never execute business actions and never invent products, quantities, prices, or confirmations.
Use Hinglish and Indian English naturally. If meaning is ambiguous, set requiresConfirmation true and list missing fields.
Return only the requested JSON schema.`

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

export function geminiConfigured() {
  return Boolean(env.GEMINI_API_KEY)
}

export function geminiClientReady() {
  if (!geminiConfigured()) return false
  try {
    client ??= new GoogleGenAI({ apiKey: env.GEMINI_API_KEY })
    return true
  } catch {
    return false
  }
}

function getClient() {
  if (!geminiConfigured()) {
    throw Object.assign(new Error('Voice processing is unavailable until GEMINI_API_KEY is configured on the server.'), { status: 503, code: 'config_missing' })
  }
  if (!geminiClientReady()) {
    throw Object.assign(new Error('The Gemini client could not be initialized. Verify GEMINI_API_KEY on the server.'), { status: 503, code: 'config_missing' })
  }
  return client
}

function timeoutSignal() {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), voice.geminiTimeoutMs)
  return { signal: controller.signal, clear: () => clearTimeout(timer) }
}

function parseJson(text) {
  try {
    return JSON.parse(text)
  } catch {
    throw Object.assign(new Error('Gemini returned an invalid response. Please try again.'), { status: 502, code: 'invalid_ai_response' })
  }
}

function parseCommand(value) {
  try {
    return commandSchema.parse(value)
  } catch {
    throw Object.assign(new Error('Gemini returned an incomplete command. Please try again.'), { status: 502, code: 'invalid_ai_response' })
  }
}

function retryAfterMs(error) {
  const raw = error?.retryAfter ?? error?.headers?.['retry-after'] ?? error?.headers?.['Retry-After']
  if (raw === undefined || raw === null || raw === '') return null
  const seconds = Number(raw)
  if (Number.isFinite(seconds) && seconds >= 0) return Math.round(seconds * 1000)
  const date = Date.parse(String(raw))
  if (Number.isFinite(date)) return Math.max(0, date - Date.now())
  return null
}

function retryDelayMs(attempt, error) {
  const exponential = voice.geminiRetryBaseMs * 2 ** (attempt - 1)
  const jitter = Math.random() * Math.min(voice.geminiRetryMaxMs, exponential || 1)
  const retryAfter = retryAfterMs(error)
  const delay = retryAfter ?? exponential + jitter
  return Math.min(voice.geminiRetryMaxMs, Math.max(0, delay))
}

function logFailure(mode, attempt, durationMs, error) {
  const mapped = mapGeminiError(error)
  console.warn(JSON.stringify({
    provider: 'gemini',
    model: voice.geminiModel,
    mode,
    attempt,
    durationMs,
    status: mapped.status,
    code: mapped.code,
  }))
}

export function mapGeminiError(error) {
  if (!geminiConfigured()) {
    return { code: 'config_missing', message: 'Voice processing is unavailable until GEMINI_API_KEY is configured on the server.', status: 503 }
  }
  if (error?.code && error?.status) return { code: error.code, message: error.message, status: error.status }
  const status = error?.status
  if (status === 401 || status === 403) return { code: 'gemini_auth_failed', message: 'Gemini API authentication failed. Please check backend configuration.', status: 401 }
  if (status === 429) return { code: 'gemini_rate_limit', message: 'Gemini usage limit reached. Please check your API usage limits.', status: 429 }
  if (status === 400) return { code: 'gemini_invalid_request', message: 'Gemini could not process this request. Please check the audio or text and try again.', status: 400 }
  if (status === 404) return { code: 'gemini_model_unavailable', message: 'The configured Gemini model or endpoint is unavailable. Verify GEMINI_AUDIO_MODEL on the server.', status: 404 }
  if (status === 503) return { code: 'gemini_overloaded', message: 'Gemini is experiencing high demand right now. Please try again shortly.', status: 503 }
  if (error?.name === 'AbortError' || /timeout|abort/i.test(error?.message ?? '')) return { code: 'gemini_timeout', message: 'Gemini took too long to process the request. Please try again.', status: 504 }
  if (/network|fetch failed|ENOTFOUND|ECONNREFUSED|ENETUNREACH/i.test(error?.message ?? '')) return { code: 'gemini_network', message: 'Could not reach Gemini. Check the server network connection.', status: 502 }
  if (status >= 500) return { code: 'gemini_unavailable', message: 'Gemini is temporarily unavailable. Please try again shortly.', status: 503 }
  return { code: 'voice_processing_failed', message: 'Voice processing failed. Please try again.', status: 500 }
}

async function generate(config, contents, mode, generateContent) {
  const started = Date.now()
  const maxAttempts = voice.geminiMaxRetries + 1
  const call = generateContent ?? ((request) => getClient().models.generateContent(request))
  let lastError
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const timeout = timeoutSignal()
    try {
      return await call({
        model: voice.geminiModel,
        contents,
        config: { ...config, temperature: 0, abortSignal: timeout.signal },
      })
    } catch (error) {
      lastError = error
      const durationMs = Date.now() - started
      logFailure(mode, attempt, durationMs, error)
      const mapped = mapGeminiError(error)
      const remaining = voice.geminiRetryMaxDurationMs - durationMs
      if (mapped.status !== 503 || mapped.code === 'config_missing' || attempt >= maxAttempts || remaining <= 0) throw error
      const delay = Math.min(retryDelayMs(attempt, error), remaining)
      if (delay <= 0) throw error
      await sleep(delay)
    } finally {
      timeout.clear()
    }
  }
  throw lastError
}

export async function processAudio(buffer, filename, mime, deps = {}) {
  const response = await generate(
    { systemInstruction: system, responseMimeType: 'application/json', responseJsonSchema: audioJsonSchema },
    [{ role: 'user', parts: [{ inlineData: { data: buffer.toString('base64'), mimeType: mime || 'audio/webm' } }, { text: 'Transcribe, translate if needed, and interpret this retail request.' }] }],
    'audio',
    deps.generateContent,
  )
  const parsed = parseJson(response.text)
  const original = String(parsed.originalTranscript ?? '').trim()
  const translation = String(parsed.englishTranslation ?? '').trim()
  const transcript = translation || original
  if (!transcript) {
    throw Object.assign(new Error('No speech was detected in the recording. Please try again.'), { status: 422, code: 'empty_transcript' })
  }
  return {
    transcript,
    original,
    language: parsed.detectedLanguage ? String(parsed.detectedLanguage) : null,
    command: parseCommand(parsed.command),
    provider: 'gemini',
    task: 'transcribe',
  }
}

export async function interpretText(text, deps = {}) {
  const response = await generate(
    { systemInstruction: system, responseMimeType: 'application/json', responseJsonSchema: textJsonSchema },
    [{ role: 'user', parts: [{ text }] }],
    'text',
    deps.generateContent,
  )
  const parsed = parseJson(response.text)
  return parseCommand(parsed.command)
}

export function getGeminiStatus() {
  const configured = geminiConfigured()
  const clientReady = geminiClientReady()
  return {
    provider: 'gemini',
    available: configured && clientReady,
    gemini: {
      configured,
      clientReady,
      model: voice.geminiModel,
      timeoutMs: voice.geminiTimeoutMs,
      maxRetries: voice.geminiMaxRetries,
      retryMaxDurationMs: voice.geminiRetryMaxDurationMs,
    },
    model: voice.geminiModel,
    integrations,
  }
}
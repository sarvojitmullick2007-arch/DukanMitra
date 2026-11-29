import OpenAI from 'openai'
import { env, voice } from '../config.js'
import { transcribeLocal } from './whisper.js'

export const TRANSCRIPTION_MODEL = env.TRANSCRIPTION_MODEL ?? 'whisper-1'

export function openaiClientReady() {
  if (!env.OPENAI_API_KEY) return false
  try { new OpenAI({ apiKey: env.OPENAI_API_KEY }); return true } catch { return false }
}

export function mapOpenAiError(e) {
  if (!env.OPENAI_API_KEY) return { code: 'config_missing', message: 'Voice transcription is unavailable until OPENAI_API_KEY is configured on the server.', status: 503 }
  const err = e
  const status = err?.status ?? err?.response?.status
  if (status === 401) return { code: 'auth_failed', message: 'OpenAI rejected the API key. Verify OPENAI_API_KEY on the server.', status: 401 }
  if (status === 402 || err?.code === 'insufficient_quota' || err?.code === 'credit_balance_exhausted') return { code: 'insufficient_quota', message: 'OpenAI credits or billing are exhausted. Add credits to use voice.', status: 402 }
  if (status === 429) return { code: 'rate_limit', message: 'OpenAI rate limit reached. Please wait a moment and retry.', status: 429 }
  if (err?.name === 'AbortError' || err?.code === 'ETIMEDOUT' || /timeout/i.test(err?.message ?? '')) return { code: 'timeout', message: 'The transcription request timed out. Please try again.', status: 504 }
  if (err?.code === 'ENOTFOUND' || err?.code === 'ECONNREFUSED' || /network|fetch failed|ENETUNREACH/i.test(err?.message ?? '')) return { code: 'network', message: 'Could not reach OpenAI. Check the server network connection.', status: 502 }
  return { code: 'transcription_failed', message: err?.message ?? 'Transcription failed.', status: 500 }
}

export async function transcribe(buffer, filename, mime) {
  const client = new OpenAI({ apiKey: env.OPENAI_API_KEY })
  const bytes = new Uint8Array(buffer)
  const file = new File([bytes], filename || 'recording.webm', { type: mime || 'audio/webm' })
  const result = await client.audio.transcriptions.create(
    { file, model: TRANSCRIPTION_MODEL },
    { timeout: 30000 },
  )
  return result.text
}

export async function transcribeAuto(buffer, filename, mime) {
  if (voice.provider === 'local') return transcribeLocal(buffer, filename, mime)
  const text = await transcribe(buffer, filename, mime)
  return { text, language: null, task: 'transcribe', provider: 'openai' }
}
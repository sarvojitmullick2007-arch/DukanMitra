import OpenAI from 'openai'
import { env } from '../config.js'

export const TRANSCRIPTION_MODEL = env.TRANSCRIPTION_MODEL ?? 'whisper-1'

export function openaiClientReady(): boolean {
  if (!env.OPENAI_API_KEY) return false
  try { new OpenAI({ apiKey: env.OPENAI_API_KEY }); return true } catch { return false }
}

export type OpenAiErrorCode =
  | 'config_missing' | 'auth_failed' | 'insufficient_quota' | 'rate_limit'
  | 'timeout' | 'network' | 'transcription_failed' | 'unknown'

export function mapOpenAiError(e: unknown): { code: OpenAiErrorCode; message: string; status: number } {
  if (!env.OPENAI_API_KEY) return { code: 'config_missing', message: 'Voice transcription is unavailable until OPENAI_API_KEY is configured on the server.', status: 503 }
  const err = e as { status?: number; response?: { status?: number }; code?: string; message?: string; name?: string }
  const status = err?.status ?? err?.response?.status
  if (status === 401) return { code: 'auth_failed', message: 'OpenAI rejected the API key. Verify OPENAI_API_KEY on the server.', status: 401 }
  if (status === 402 || err?.code === 'insufficient_quota') return { code: 'insufficient_quota', message: 'OpenAI credits or billing are exhausted. Add credits to use voice.', status: 402 }
  if (status === 429) return { code: 'rate_limit', message: 'OpenAI rate limit reached. Please wait a moment and retry.', status: 429 }
  if (err?.name === 'AbortError' || err?.code === 'ETIMEDOUT' || /timeout/i.test(err?.message ?? '')) return { code: 'timeout', message: 'The transcription request timed out. Please try again.', status: 504 }
  if (err?.code === 'ENOTFOUND' || err?.code === 'ECONNREFUSED' || /network|fetch failed|ENETUNREACH/i.test(err?.message ?? '')) return { code: 'network', message: 'Could not reach OpenAI. Check the server network connection.', status: 502 }
  return { code: 'transcription_failed', message: err?.message ?? 'Transcription failed.', status: 500 }
}

export async function transcribe(buffer: Buffer, filename: string, mime: string): Promise<string> {
  const client = new OpenAI({ apiKey: env.OPENAI_API_KEY })
  const bytes = new Uint8Array(buffer)
  const file = new File([bytes], filename || 'recording.webm', { type: mime || 'audio/webm' })
  const result = await client.audio.transcriptions.create(
    { file, model: TRANSCRIPTION_MODEL as never },
    { timeout: 30000 },
  )
  return result.text
}
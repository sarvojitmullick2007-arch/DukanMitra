/** Backend boundary for production voice flows. No OpenAI key is ever present here. */
import { authFetch } from './api'
const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000'

export class VoiceError extends Error {
  code?: string
  constructor(message: string, code?: string) { super(message); this.name = 'VoiceError'; this.code = code }
}

async function parseError(response: Response): Promise<VoiceError> {
  const body = await response.json().catch(() => ({}))
  return new VoiceError(body.error ?? `Request failed (${response.status}).`, body.code)
}

export async function getVoiceStatus() {
  const response = await fetch(`${API_URL}/api/voice/status`)
  if (!response.ok) throw await parseError(response)
  return response.json() as Promise<{ openai: { configured: boolean; clientReady: boolean }; transcription: 'ready' | 'not_configured'; model: string; integrations: { database: boolean; openai: boolean } }>
}

export async function uploadRecording(audio: Blob, token: string) {
  const form = new FormData(); form.append('audio', audio, 'recording.webm')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 45000)
  try {
    const response = await fetch(`${API_URL}/api/voice/transcribe`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form, signal: controller.signal })
    if (!response.ok) throw await parseError(response)
    return response.json() as Promise<{ interactionId: string; transcript: string }>
  } catch (e) {
    if (e instanceof VoiceError) throw e
    if (e instanceof Error && e.name === 'AbortError') throw new VoiceError('The transcription request timed out. Please try again.', 'timeout')
    throw new VoiceError('Could not reach the server. Check that the backend is running.', 'network')
  } finally { clearTimeout(timer) }
}

export type Command = Record<string, unknown>
export async function interpret(text: string) {
  return authFetch('/api/voice/interpret', { method: 'POST', body: JSON.stringify({ text }) }) as Promise<{ command: Command }>
}
export async function execute(command: Command, idempotencyKey: string, confirmed = false) {
  return authFetch('/api/voice/execute', { method: 'POST', headers: { 'Idempotency-Key': idempotencyKey }, body: JSON.stringify({ command, confirmed }) })
}
/** Backend boundary for production voice flows. No Gemini key is ever present here. */
import { authFetch } from './api'
import { resolveVoiceTimeoutMs } from './voice-config'
const API_URL = import.meta.env.VITE_API_URL || ''
const STATUS_TIMEOUT_MS = 10000

export class VoiceError extends Error {
  constructor(message, code) { super(message); this.name = 'VoiceError'; this.code = code }
}

async function parseError(response) {
  const body = await response.json().catch(() => ({}))
  const fallback = response.status === 404
    ? 'The voice status endpoint was not found. Check the backend routes.'
    : response.status === 401
      ? 'The voice service rejected the request. Please sign in again.'
      : response.status === 503
        ? 'Gemini is experiencing high demand right now. Please try again shortly.'
        : `Request failed (${response.status}).`
  return new VoiceError(body.error ?? fallback, body.code)
}

export async function getVoiceStatus() {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), STATUS_TIMEOUT_MS)
  try {
    const response = await fetch(`${API_URL}/api/voice/status`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    if (!response.ok) throw await parseError(response)
    return await response.json()
  } catch (e) {
    if (e instanceof VoiceError) throw e
    if (e instanceof Error && e.name === 'AbortError') throw new VoiceError('The voice status request timed out. Please try again.', 'timeout')
    throw new VoiceError('Could not reach the backend. Check that the server is running.', 'network')
  } finally { clearTimeout(timer) }
}

export async function uploadRecording(audio, token) {
  const form = new FormData(); form.append('audio', audio, 'recording.webm')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), resolveVoiceTimeoutMs())
  try {
    const response = await fetch(`${API_URL}/api/voice/transcribe`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form, signal: controller.signal })
    if (!response.ok) throw await parseError(response)
    return response.json()
  } catch (e) {
    if (e instanceof VoiceError) throw e
    if (e instanceof Error && e.name === 'AbortError') throw new VoiceError('Gemini took too long to process the request. Please try again.', 'timeout')
    throw new VoiceError('Could not reach the server. Check that the backend is running.', 'network')
  } finally { clearTimeout(timer) }
}

export function interpret(text) {
  return authFetch('/api/voice/interpret', { method: 'POST', body: JSON.stringify({ text }) })
}
export function execute(command, idempotencyKey, confirmed = false) {
  return authFetch('/api/voice/execute', { method: 'POST', headers: { 'Idempotency-Key': idempotencyKey }, body: JSON.stringify({ command, confirmed }) })
}
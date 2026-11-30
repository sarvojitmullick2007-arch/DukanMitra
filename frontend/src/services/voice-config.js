export const DEFAULT_VOICE_TIMEOUT_MS = 120000

export function resolveVoiceTimeoutMs(env = import.meta.env) {
  const value = Number(env?.VITE_VOICE_TIMEOUT_MS)
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_VOICE_TIMEOUT_MS
}
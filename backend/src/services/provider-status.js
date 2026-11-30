import { integrations } from '../config.js'
import { getGeminiStatus } from './gemini.js'

export const LANGUAGES = ['auto', 'hi', 'en', 'bn', 'mr', 'ta', 'te', 'gu', 'kn', 'ml', 'pa']

export async function getProviderStatus() {
  const gemini = getGeminiStatus()
  return {
    provider: gemini.provider,
    available: gemini.available,
    gemini: gemini.gemini,
    model: gemini.model,
    languages: LANGUAGES,
    integrations,
  }
}
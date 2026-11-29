import 'dotenv/config'
import { z } from 'zod'

const blankToUndefined = (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v)
const bool = (v) => (v === true || v === 'true' || v === '1')
const schema = z.object({
  DATABASE_URL: z.preprocess(blankToUndefined, z.string().optional()),
  DATABASE_URL_UNPOOLED: z.preprocess(blankToUndefined, z.string().optional()),
  OPENAI_API_KEY: z.preprocess(blankToUndefined, z.string().min(1).optional()),
  JWT_SECRET: z.preprocess(blankToUndefined, z.string().min(24).optional()),
  TRANSCRIPTION_MODEL: z.preprocess(blankToUndefined, z.string().min(1).optional()),
  PORT: z.coerce.number().default(4000),

  VOICE_PROVIDER: z.preprocess(blankToUndefined, z.enum(['local', 'openai']).optional()),
  OPENAI_VOICE_FALLBACK_ENABLED: z.preprocess(bool, z.boolean().optional()),
  WHISPER_URL: z.preprocess(blankToUndefined, z.string().url().optional()),
  WHISPER_MODEL: z.preprocess(blankToUndefined, z.string().min(1).optional()),
  WHISPER_LANGUAGE: z.preprocess(blankToUndefined, z.string().min(1).optional()),
  WHISPER_TRANSLATE: z.preprocess(bool, z.boolean().optional()),
  WHISPER_TIMEOUT_MS: z.preprocess(blankToUndefined, z.coerce.number().positive().optional()),
})
export const env = schema.parse(process.env)
export const integrations = { database: Boolean(env.DATABASE_URL), openai: Boolean(env.OPENAI_API_KEY) }
export const voice = {
  provider: env.VOICE_PROVIDER ?? 'local',
  openaiFallback: env.OPENAI_VOICE_FALLBACK_ENABLED ?? false,
  whisperUrl: env.WHISPER_URL ?? 'http://whisper:8080',
  whisperModel: env.WHISPER_MODEL ?? 'small',
  whisperLanguage: env.WHISPER_LANGUAGE ?? 'auto',
  whisperTranslate: env.WHISPER_TRANSLATE ?? true,
  whisperTimeoutMs: env.WHISPER_TIMEOUT_MS ?? 120000,
}
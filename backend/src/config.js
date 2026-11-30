import 'dotenv/config'
import { z } from 'zod'

const blankToUndefined = (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v)
const schema = z.object({
  DATABASE_URL: z.preprocess(blankToUndefined, z.string().optional()),
  DATABASE_URL_UNPOOLED: z.preprocess(blankToUndefined, z.string().optional()),
  GEMINI_API_KEY: z.preprocess(blankToUndefined, z.string().min(1).optional()),
  GEMINI_AUDIO_MODEL: z.preprocess(blankToUndefined, z.string().min(1).optional()),
  GEMINI_TIMEOUT_MS: z.preprocess(blankToUndefined, z.coerce.number().positive().optional()),
  GEMINI_MAX_RETRIES: z.preprocess(blankToUndefined, z.coerce.number().int().min(0).optional()),
  GEMINI_RETRY_BASE_MS: z.preprocess(blankToUndefined, z.coerce.number().min(0).optional()),
  GEMINI_RETRY_MAX_MS: z.preprocess(blankToUndefined, z.coerce.number().min(0).optional()),
  GEMINI_RETRY_MAX_DURATION_MS: z.preprocess(blankToUndefined, z.coerce.number().min(0).optional()),
  JWT_SECRET: z.preprocess(blankToUndefined, z.string().min(24).optional()),
  PORT: z.coerce.number().default(4000),
})
export const env = schema.parse(process.env)
export const integrations = { database: Boolean(env.DATABASE_URL), gemini: Boolean(env.GEMINI_API_KEY) }
export const voice = {
  provider: 'gemini',
  geminiModel: env.GEMINI_AUDIO_MODEL ?? 'gemini-4-hydrogen',
  geminiTimeoutMs: env.GEMINI_TIMEOUT_MS ?? 120000,
  geminiMaxRetries: env.GEMINI_MAX_RETRIES ?? 2,
  geminiRetryBaseMs: env.GEMINI_RETRY_BASE_MS ?? 500,
  geminiRetryMaxMs: env.GEMINI_RETRY_MAX_MS ?? 8000,
  geminiRetryMaxDurationMs: env.GEMINI_RETRY_MAX_DURATION_MS ?? 20000,
}
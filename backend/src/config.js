import 'dotenv/config'
console.log('ENV CHECK:', {
  cwd: process.cwd(),
  openaiKeyFound: Boolean(process.env.OPENAI_API_KEY),
})
import { z } from 'zod'

const blankToUndefined = (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v)
const schema = z.object({
  DATABASE_URL: z.preprocess(blankToUndefined, z.string().optional()),
  OPENAI_API_KEY: z.preprocess(blankToUndefined, z.string().min(1).optional()),
  JWT_SECRET: z.preprocess(blankToUndefined, z.string().min(24).optional()),
  TRANSCRIPTION_MODEL: z.preprocess(blankToUndefined, z.string().min(1).optional()),
  PORT: z.coerce.number().default(4000),
})
export const env = schema.parse(process.env)
export const integrations = { database: Boolean(env.DATABASE_URL), openai: Boolean(env.OPENAI_API_KEY) }
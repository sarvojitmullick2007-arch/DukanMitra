import 'dotenv/config'
import { z } from 'zod'

const schema = z.object({
  DATABASE_URL: z.string().url().optional(),
  OPENAI_API_KEY: z.string().min(1).optional(),
  JWT_SECRET: z.string().min(24).optional(),
  PORT: z.coerce.number().default(4000),
})
export const env = schema.parse(process.env)
export const integrations = { database: Boolean(env.DATABASE_URL), openai: Boolean(env.OPENAI_API_KEY) }

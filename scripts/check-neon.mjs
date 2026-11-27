import 'dotenv/config'
import { Client } from 'pg'

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is empty. Paste your Neon connection string into .env first.')
  process.exit(1)
}

const client = new Client({ connectionString: process.env.DATABASE_URL })
try {
  await client.connect()
  const { rows } = await client.query('select current_database() as database, version() as version')
  console.log(`Connected to Neon database: ${rows[0].database}`)
} finally {
  await client.end().catch(() => undefined)
}

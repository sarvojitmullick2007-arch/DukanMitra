import OpenAI from 'openai'
import { env, voice } from '../config.js'
import { commandSchema } from '../types.js'
import { interpretLocal } from './local-interpreter.js'

const system = `You are the command-understanding layer for an Indian retailer. Extract only the supplied JSON schema. Never execute business actions. If meaning is ambiguous, set requiresConfirmation true and state missing fields. Convert Hinglish and Indian English naturally.`
export async function interpretCommand(text) {
  if (!env.OPENAI_API_KEY) throw new Error('AI interpretation is unavailable: OPENAI_API_KEY is not configured.')
  const client = new OpenAI({ apiKey: env.OPENAI_API_KEY })
  const response = await client.responses.create({ model: 'gpt-4.1-mini', input: [{ role: 'system', content: system }, { role: 'user', content: text }], text: { format: { type: 'json_schema', name: 'retail_command', strict: false, schema: { type: 'object', properties: { intent: { type: 'string', enum: ['record_sale', 'record_purchase', 'add_inventory', 'remove_inventory', 'inventory_query', 'sales_query', 'purchases_query', 'low_stock_query', 'top_product_query', 'slow_movers_query', 'create_reminder', 'undo_transaction', 'unknown'] }, product: { type: 'string' }, brand: { type: 'string' }, variant: { type: 'string' }, quantity: { type: 'number' }, unit: { type: 'string', enum: ['PIECE', 'PACKET', 'BOTTLE', 'BOX', 'GRAM', 'KILOGRAM', 'MILLILITRE', 'LITRE'] }, price: { type: 'number' }, period: { type: 'string', enum: ['today', 'yesterday', 'week', 'month'] }, requiresConfirmation: { type: 'boolean' }, confidence: { type: 'number' }, missing: { type: 'array', items: { type: 'string' } } }, required: ['intent', 'requiresConfirmation', 'confidence', 'missing'], additionalProperties: false } } } })
  return commandSchema.parse(JSON.parse(response.output_text))
}

export async function interpretAuto(text) {
  if (voice.provider === 'local') return interpretLocal(text)
  return interpretCommand(text)
}
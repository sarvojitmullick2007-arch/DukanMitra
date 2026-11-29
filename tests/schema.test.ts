import { test } from 'node:test'
import assert from 'node:assert/strict'
import { commandSchema } from '../backend/src/types.js'

test('accepts a valid sale command', () => {
  const c = commandSchema.parse({ intent: 'record_sale', product: 'Maggi', quantity: 2, unit: 'PACKET', requiresConfirmation: false, confidence: 0.9 })
  assert.equal(c.intent, 'record_sale')
  assert.deepEqual(c.missing, [])
})
test('defaults missing to empty array', () => {
  const c = commandSchema.parse({ intent: 'low_stock_query', requiresConfirmation: true, confidence: 0.5 })
  assert.deepEqual(c.missing, [])
})
test('rejects unknown intent', () => {
  assert.throws(() => commandSchema.parse({ intent: 'hack', requiresConfirmation: true, confidence: 1 }))
})
test('accepts new query intents and yesterday period', () => {
  assert.equal(commandSchema.parse({ intent: 'purchases_query', period: 'yesterday', requiresConfirmation: false, confidence: 1 }).period, 'yesterday')
  assert.equal(commandSchema.parse({ intent: 'slow_movers_query', requiresConfirmation: false, confidence: 1 }).intent, 'slow_movers_query')
})
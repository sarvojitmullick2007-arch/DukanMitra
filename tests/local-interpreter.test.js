import { test } from 'node:test'
import assert from 'node:assert/strict'
import { interpretLocal } from '../backend/src/services/local-interpreter.js'

test('sell 2 kg rice extracts a confirmed sale', () => {
  const c = interpretLocal('sell 2 kg rice')
  assert.equal(c.intent, 'record_sale')
  assert.equal(c.product, 'rice')
  assert.equal(c.quantity, 2)
  assert.equal(c.unit, 'KILOGRAM')
  assert.equal(c.requiresConfirmation, true)
})

test('number words are parsed', () => {
  const c = interpretLocal('sell two kg rice')
  assert.equal(c.quantity, 2)
  assert.equal(c.unit, 'KILOGRAM')
})

test('plural units and trailing punctuation are cleaned', () => {
  const c = interpretLocal('Sell 2 kgs of rice.')
  assert.equal(c.product, 'rice')
  assert.equal(c.unit, 'KILOGRAM')
})

test('add 50 packets of Parle-G is an inventory addition', () => {
  const c = interpretLocal('add 50 packets of Parle-G')
  assert.equal(c.intent, 'add_inventory')
  assert.equal(c.product, 'Parle-G')
  assert.equal(c.quantity, 50)
  assert.equal(c.unit, 'PACKET')
})

test('stock question is an inventory query', () => {
  const c = interpretLocal('what is the stock of sugar')
  assert.equal(c.intent, 'inventory_query')
  assert.equal(c.product, 'sugar')
})

test('low stock and sales questions map to query intents', () => {
  assert.equal(interpretLocal('show low stock items').intent, 'low_stock_query')
  assert.equal(interpretLocal('today sales').intent, 'sales_query')
  assert.equal(interpretLocal('today sales').period, 'today')
})

test('undo maps to undo_transaction', () => {
  assert.equal(interpretLocal('undo last sale').intent, 'undo_transaction')
})

test('missing product is reported', () => {
  const c = interpretLocal('sell 2 kg')
  assert.equal(c.intent, 'record_sale')
  assert.ok(c.missing.includes('product'))
})

test('unrelated speech is unknown', () => {
  assert.equal(interpretLocal('hello there').intent, 'unknown')
})
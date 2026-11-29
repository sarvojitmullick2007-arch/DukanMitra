import { test } from 'node:test'
import assert from 'node:assert/strict'
import { toBase } from '../backend/src/services/units.js'

test('converts kilograms to grams', () => {
  assert.equal(toBase(2, 'KILOGRAM' as never, 'GRAM' as never), 2000)
})
test('converts millilitres to litres', () => {
  assert.equal(toBase(500, 'MILLILITRE' as never, 'LITRE' as never), 0.5)
})
test('identity conversion', () => {
  assert.equal(toBase(7, 'PIECE' as never, 'PIECE' as never), 7)
})
test('rejects cross-type conversion', () => {
  assert.throws(() => toBase(1, 'KILOGRAM' as never, 'LITRE' as never))
})
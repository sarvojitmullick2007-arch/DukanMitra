import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AppError, errorResponse } from '../backend/src/services/errors.js'

test('AppError keeps status and code', () => {
  const error = new AppError('No product matched.', 'product_not_found', 404)
  assert.equal(error.status, 404)
  assert.equal(error.code, 'product_not_found')
})

test('errorResponse maps AppError only', () => {
  assert.deepEqual(errorResponse(new AppError('Missing quantity.', 'missing_quantity', 400)), {
    status: 400,
    body: { error: 'Missing quantity.', code: 'missing_quantity' },
  })
  assert.equal(errorResponse(new Error('boom')), null)
})
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mapVoiceError } from '../backend/src/routes/voice.js'
import { AppError } from '../backend/src/services/errors.js'

test('maps AppError to its status and code', () => {
  assert.deepEqual(mapVoiceError(new AppError('No product matched.', 'product_not_found', 404)), {
    status: 404,
    code: 'product_not_found',
    message: 'No product matched.',
  })
})

test('maps provider errors with status and code', () => {
  assert.deepEqual(mapVoiceError(Object.assign(new Error('Timed out.'), { status: 504, code: 'timeout' })), {
    status: 504,
    code: 'timeout',
    message: 'Timed out.',
  })
})
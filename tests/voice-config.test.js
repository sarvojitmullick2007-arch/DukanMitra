import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_VOICE_TIMEOUT_MS, resolveVoiceTimeoutMs } from '../frontend/src/services/voice-config.js'

test('uses the default timeout when unset', () => {
  assert.equal(resolveVoiceTimeoutMs({}), DEFAULT_VOICE_TIMEOUT_MS)
})

test('uses a positive configured timeout', () => {
  assert.equal(resolveVoiceTimeoutMs({ VITE_VOICE_TIMEOUT_MS: '90000' }), 90000)
})

test('falls back for invalid timeout values', () => {
  assert.equal(resolveVoiceTimeoutMs({ VITE_VOICE_TIMEOUT_MS: '-1' }), DEFAULT_VOICE_TIMEOUT_MS)
})
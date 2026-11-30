import { test } from 'node:test'
import assert from 'node:assert/strict'

process.env.GEMINI_API_KEY = 'test-key'
process.env.GEMINI_AUDIO_MODEL = 'gemini-4-hydrogen'
process.env.GEMINI_MAX_RETRIES = '2'
process.env.GEMINI_RETRY_BASE_MS = '1'
process.env.GEMINI_RETRY_MAX_MS = '5'
process.env.GEMINI_RETRY_MAX_DURATION_MS = '100'

const { mapGeminiError, getGeminiStatus, processAudio } = await import('../backend/src/services/gemini.js')
const { env } = await import('../backend/src/config.js')

const audioResponse = {
  text: JSON.stringify({
    detectedLanguage: 'en',
    originalTranscript: 'I sold 2 packets of Maggi',
    englishTranslation: 'I sold 2 packets of Maggi',
    command: {
      intent: 'record_sale',
      product: 'Maggi',
      quantity: 2,
      unit: 'PACKET',
      requiresConfirmation: false,
      confidence: 0.95,
      missing: [],
    },
  }),
}

test('reports Gemini as configured without a network call', () => {
  const status = getGeminiStatus()
  assert.equal(status.provider, 'gemini')
  assert.equal(status.available, true)
  assert.equal(status.gemini.model, 'gemini-4-hydrogen')
})

test('maps Gemini overload with the upstream 503', () => {
  assert.deepEqual(mapGeminiError(Object.assign(new Error('high demand'), { status: 503 })), {
    code: 'gemini_overloaded',
    message: 'Gemini is experiencing high demand right now. Please try again shortly.',
    status: 503,
  })
})

test('maps Gemini rate limits separately', () => {
  assert.deepEqual(mapGeminiError(Object.assign(new Error('slow down'), { status: 429 })), {
    code: 'gemini_rate_limit',
    message: 'Gemini usage limit reached. Please check your API usage limits.',
    status: 429,
  })
})

test('maps Gemini authentication failures', () => {
  assert.deepEqual(mapGeminiError(Object.assign(new Error('denied'), { status: 401 })), {
    code: 'gemini_auth_failed',
    message: 'Gemini API authentication failed. Please check backend configuration.',
    status: 401,
  })
})

test('maps Gemini timeouts', () => {
  assert.deepEqual(mapGeminiError(Object.assign(new Error('aborted'), { name: 'AbortError' })), {
    code: 'gemini_timeout',
    message: 'Gemini took too long to process the request. Please try again.',
    status: 504,
  })
})

test('retries a transient 503 and then succeeds', async () => {
  let calls = 0
  const result = await processAudio(Buffer.from('audio'), 'recording.webm', 'audio/webm', {
    generateContent: async () => {
      calls += 1
      if (calls === 1) throw Object.assign(new Error('high demand'), { status: 503 })
      return audioResponse
    },
  })
  assert.equal(calls, 2)
  assert.equal(result.command.intent, 'record_sale')
})

test('does not retry a 429 rate limit', async () => {
  let calls = 0
  await assert.rejects(
    processAudio(Buffer.from('audio'), 'recording.webm', 'audio/webm', {
      generateContent: async () => {
        calls += 1
        throw Object.assign(new Error('slow down'), { status: 429 })
      },
    }),
    (error) => error.status === 429,
  )
  assert.equal(calls, 1)
})

test('does not retry an authentication failure', async () => {
  let calls = 0
  await assert.rejects(
    processAudio(Buffer.from('audio'), 'recording.webm', 'audio/webm', {
      generateContent: async () => {
        calls += 1
        throw Object.assign(new Error('denied'), { status: 401 })
      },
    }),
    (error) => error.status === 401,
  )
  assert.equal(calls, 1)
})

test('stops retrying after the configured limit', async () => {
  let calls = 0
  await assert.rejects(
    processAudio(Buffer.from('audio'), 'recording.webm', 'audio/webm', {
      generateContent: async () => {
        calls += 1
        throw Object.assign(new Error('high demand'), { status: 503 })
      },
    }),
    (error) => error.status === 503,
  )
  assert.equal(calls, 3)
})

test('maps missing configuration', () => {
  env.GEMINI_API_KEY = undefined
  assert.equal(mapGeminiError(new Error('no key')).code, 'config_missing')
})
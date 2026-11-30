import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const enabled = process.env.GEMINI_INTEGRATION === '1' && Boolean(process.env.GEMINI_API_KEY)

test('real Gemini audio transcription and command extraction', { skip: enabled ? false : 'set GEMINI_INTEGRATION=1 and GEMINI_API_KEY to run' }, async () => {
  const fixture = process.env.GEMINI_AUDIO_FIXTURE
  if (!fixture) return 'set GEMINI_AUDIO_FIXTURE to an audio file'
  const buffer = await readFile(fixture)
  const { processAudio } = await import('../backend/src/services/gemini.js')
  const result = await processAudio(buffer, fixture, process.env.GEMINI_AUDIO_MIME ?? 'audio/webm')
  assert.equal(result.provider, 'gemini')
  assert.ok(result.transcript)
  assert.ok(result.command.intent)
})
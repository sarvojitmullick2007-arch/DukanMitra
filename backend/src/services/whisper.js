import { spawn } from 'node:child_process'
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { voice } from '../config.js'

export class WhisperError extends Error {
  constructor(message, code, status = 502) { super(message); this.name = 'WhisperError'; this.code = code; this.status = status }
}

export function whisperConfigured() { return Boolean(voice.whisperUrl) }

function convertToWav(inputPath, outputPath) {
  return new Promise((resolve, reject) => {
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-i', inputPath, '-ac', '1', '-ar', '16000', '-f', 'wav', outputPath], { stdio: 'ignore' })
    ff.on('error', () => reject(new WhisperError('Audio conversion requires FFmpeg on the server.', 'ffmpeg_missing', 500)))
    ff.on('close', (code) => (code === 0 ? resolve() : reject(new WhisperError('Could not convert the recording to a supported format.', 'convert_failed', 400))))
  })
}

export function mapWhisperError(e) {
  if (e instanceof WhisperError) return e
  if (e?.name === 'AbortError') return new WhisperError('The local speech service timed out.', 'timeout', 504)
  if (/fetch failed|ECONNREFUSED|ENOTFOUND|EHOSTUNREACH/i.test(e?.message ?? '')) return new WhisperError('The local speech service is unavailable.', 'whisper_unavailable', 503)
  return new WhisperError(e?.message ?? 'Local transcription failed.', 'whisper_failed', 500)
}

export async function whisperHealth() {
  try {
    const res = await fetch(`${voice.whisperUrl}/health`, { signal: AbortSignal.timeout(3000) })
    return { ok: res.ok, status: res.status }
  } catch { return { ok: false, status: 0 } }
}

export async function transcribeLocal(buffer, filename, mime) {
  let dir
  try {
    dir = await mkdtemp(join(tmpdir(), 'dm-whisper-'))
    const input = join(dir, 'input.webm')
    const output = join(dir, 'output.wav')
    await writeFile(input, buffer)
    await convertToWav(input, output)
    const wav = await readFile(output)

    const form = new FormData()
    form.append('file', new Blob([wav], { type: 'audio/wav' }), 'recording.wav')
    form.append('response_format', 'verbose_json')
    form.append('language', voice.whisperLanguage)
    form.append('translate', voice.whisperTranslate ? 'true' : 'false')

    const res = await fetch(`${voice.whisperUrl}/inference`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(voice.whisperTimeoutMs),
    })
    if (!res.ok) {
      const detail = await res.text().catch(() => '')
      throw new WhisperError(`Local speech service returned ${res.status}. ${detail.slice(0, 200)}`.trim(), 'whisper_failed', 502)
    }
    const data = await res.json().catch(() => ({}))
    const text = String(data.text ?? '').trim()
    if (!text) throw new WhisperError('No speech was detected in the recording.', 'empty_transcript', 422)
    return { text, language: data.language ?? null, task: data.task ?? (voice.whisperTranslate ? 'translate' : 'transcribe'), provider: 'local' }
  } catch (e) {
    throw mapWhisperError(e)
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}
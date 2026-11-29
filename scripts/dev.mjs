import { spawn } from 'node:child_process'

const isWin = process.platform === 'win32'
const npm = isWin ? 'npm.cmd' : 'npm'
const children = []
let shuttingDown = false

function shutdown(code) {
  if (shuttingDown) return
  shuttingDown = true
  for (const child of children) {
    try { child.kill() } catch {}
  }
  process.exit(code ?? 0)
}

function run(script) {
  const child = spawn(npm, ['run', script], { stdio: 'inherit', shell: isWin })
  children.push(child)
  child.on('exit', (code) => shutdown(code ?? 0))
}

run('dev:backend')
run('dev:frontend')

process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))
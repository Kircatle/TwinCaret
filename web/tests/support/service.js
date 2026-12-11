import { once } from 'node:events'
import { execFile, spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'
import { promisify } from 'node:util'

const exec = promisify(execFile)
const root = fileURLToPath(new URL('../../../', import.meta.url))

export async function until(predicate, message = 'condition', timeout = 7000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    if (await predicate()) return
    await sleep(40)
  }
  throw new Error('Timed out waiting for ' + message)
}

export async function freePort() {
  const probe = createServer()
  probe.listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const { port } = probe.address()
  await new Promise(resolve => probe.close(resolve))
  return port
}

export async function stop(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return
  const exited = once(child, 'exit')
  child.kill('SIGTERM')
  await exited
}

export async function service(t, ttl = 1800) {
  const dir = await mkdtemp(join(tmpdir(), 'twincaret-test-'))
  const redisPort = await freePort()
  const redisCli = async (...args) => (await exec('redis-cli', ['-p', String(redisPort), '--raw', ...args])).stdout.trim()
  let redis, app, base
  t.after(async () => {
    await stop(app)
    await stop(redis)
    await rm(dir, { recursive: true, force: true })
  })

  async function startRedis() {
    redis = spawn('redis-server', ['--bind', '127.0.0.1', '--port', String(redisPort),
      '--dir', dir, '--save', '', '--appendonly', 'no'], { stdio: 'ignore' })
    await once(redis, 'spawn')
    await until(() => redisCli('PING').then(reply => reply === 'PONG', () => false), 'Redis')
  }

  async function startApp() {
    const address = base ? new URL(base).host : '127.0.0.1:' + await freePort()
    base = 'http://' + address
    app = spawn(join(root, 'target/debug/twincaret'), [], {
      cwd: root, stdio: ['ignore', 'ignore', 'inherit'],
      env: {
        ...process.env, LISTEN_ADDR: address, REDIS_URL: 'redis://127.0.0.1:' + redisPort,
        SESSION_TTL_SECONDS: String(ttl), WEB_DIST: join(dir, 'no-frontend'),
      },
    })
    await once(app, 'spawn')
    await until(() => fetch(base + '/api/health').then(response => response.status === 204, () => false), 'backend API')
  }

  await startRedis()
  await startApp()
  return {
    base, redisCli, key: path => 'twincaret:session:' + path.split('/').at(-1),
    stopApp: () => stop(app), startApp, stopRedis: () => stop(redis), startRedis,
    create: async body => {
      const response = await fetch(base + '/api/sessions', { method: 'POST', body })
      if (response.status !== 201) throw new Error('Create failed: ' + response.status)
      return (await response.json()).path
    },
  }
}

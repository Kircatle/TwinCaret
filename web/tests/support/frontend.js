import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { freePort, stop, until } from './service.js'

export async function frontend(t, backendUrl) {
  const port = await freePort()
  const base = 'http://127.0.0.1:' + port
  const web = fileURLToPath(new URL('../../', import.meta.url))
  const server = spawn(process.execPath, [
    'node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort',
  ], {
    cwd: web, env: { ...process.env, BACKEND_URL: backendUrl }, stdio: ['ignore', 'ignore', 'inherit'],
  })
  t.after(() => stop(server))
  await once(server, 'spawn')
  await until(() => fetch(base).then(response => response.ok, () => false), 'standalone frontend')
  return base
}

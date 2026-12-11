import test from 'node:test'
import assert from 'node:assert/strict'
import * as Y from 'yjs'
import { service } from '../support/service.js'

test('Redis is volatile, creating a session is atomic and an absent link stays absent', async t => {
  const app = await service(t)
  assert.equal(await app.redisCli('CONFIG', 'GET', 'appendonly'), 'appendonly\nno')
  assert.equal(await app.redisCli('CONFIG', 'GET', 'save'), 'save')
  const path = await app.create()
  assert.notEqual(path, await app.create())
  assert.match(path, /^\/s\/[0-9a-f]{32}$/)
  const ttl = Number(await app.redisCli('TTL', app.key(path)))
  assert.ok(ttl >= 1799 && ttl <= 1800)
  const invalid = await fetch(app.base + '/api/sessions', { method: 'POST', body: Uint8Array.of(255) })
  assert.equal(invalid.status, 400)
  const seed = new Y.Doc()
  seed.getText('code').insert(0, 'seed')
  const seeded = await app.create(Y.encodeStateAsUpdate(seed))
  assert.ok(Number(await app.redisCli('STRLEN', app.key(seeded))) > 2)
  await app.stopRedis()
  const failed = await fetch(app.base + '/api/sessions', { method: 'POST' })
  assert.equal(failed.status, 503)
  await app.startRedis()
  assert.equal(await app.redisCli('EXISTS', app.key(path)), '0')
})

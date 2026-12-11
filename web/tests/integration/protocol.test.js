import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import * as Y from 'yjs'
import { service, until } from '../support/service.js'
import { Peer, change } from './peer.js'
import { UPDATE } from '../../src/features/collaboration/wire.js'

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
  await app.stopRedis()
  const failed = await fetch(app.base + '/api/sessions', { method: 'POST' })
  assert.equal(failed.status, 503)
  await app.startRedis()
  const missing = new Peer(app.base, path)
  assert.equal((await missing.closed).code, 4404)
  assert.equal(await app.redisCli('EXISTS', app.key(path)), '0')
})

test('only the cookie from creating a session identifies its creator', async t => {
  const app = await service(t)
  const created = await fetch(app.base + '/api/sessions', { method: 'POST' })
  const { path } = await created.json()
  const cookie = created.headers.get('set-cookie')
  const id = path.split('/')[2]
  assert.match(cookie, new RegExp('^twincaret_creator=[0-9a-f]{32}; Path=/api/sessions/' + id +
    '; Max-Age=2592000; HttpOnly; SameSite=Strict$'))
  const secret = cookie.split(';')[0]
  assert.ok(!path.includes(secret.split('=')[1]))
  const other = (await fetch(app.base + '/api/sessions', { method: 'POST' })).headers.get('set-cookie').split(';')[0]
  const peers = [
    new Peer(app.base, path, undefined, 'theme=dark; ' + secret),
    new Peer(app.base, path),
    new Peer(app.base, path, undefined, 'twincaret_creator=' + '0'.repeat(32)),
    new Peer(app.base, path, undefined, other),
  ]
  await Promise.all(peers.map(peer => peer.ready))
  assert.deepEqual(peers.map(peer => peer.role), [1, 0, 0, 0])
  await Promise.all(peers.map(peer => peer.close()))
})

test('Yjs ↔ Yrs merges offline Unicode inserts and deletes exactly once across restarts', async t => {
  const app = await service(t)
  const seed = new Y.Doc()
  seed.getText('code').insert(0, 'начало🦀\nконец')
  const path = await app.create(Y.encodeStateAsUpdate(seed))
  const first = new Peer(app.base, path)
  const second = new Peer(app.base, path)
  await Promise.all([first.ready, second.ready])
  const a = change(first.doc, text => { text.insert(0, 'A'); text.delete(text.length - 5, 5) })
  const b = change(second.doc, text => text.insert(0, 'Б'))
  const third = new Peer(app.base, path)
  first.send(UPDATE, a)
  second.send(UPDATE, b)
  second.send(UPDATE, b)
  await third.ready
  const textOf = peer => peer.doc.getText('code').toString()
  await until(() => [first, second, third].every(peer => /^(AБ|БA)начало🦀\n$/.test(textOf(peer))), 'three converged peers')
  assert.equal(textOf(first), textOf(third))
  const isolated = new Peer(app.base, await app.create())
  await isolated.ready
  assert.equal(textOf(isolated), '')
  await Promise.all([isolated.close(), first.close(), second.close(), third.close()])
  await app.stopApp()
  await app.startApp()
  const restored = new Peer(app.base, path)
  await restored.ready
  assert.equal(textOf(restored), textOf(first))
  await restored.close()
})

test('idle sockets keep the session alive and last leave starts a fresh full TTL', async t => {
  const app = await service(t, 2)
  const path = await app.create()
  const first = new Peer(app.base, path)
  await first.ready
  await sleep(2700)
  assert.equal(await app.redisCli('EXISTS', app.key(path)), '1')
  await first.close()
  await sleep(1000)
  const returning = new Peer(app.base, path)
  await returning.ready
  const next = new Peer(app.base, path)
  await Promise.all([returning.close(), next.ready])
  await sleep(2200)
  assert.equal(await app.redisCli('EXISTS', app.key(path)), '1')
  await next.close()
  await until(async () => await app.redisCli('EXISTS', app.key(path)) === '0', 'expiration')
  assert.equal((await new Peer(app.base, path).closed).code, 4404)
})

test('a temporary Redis write failure keeps acknowledged text and can be retried', async t => {
  const app = await service(t)
  const path = await app.create()
  const peer = new Peer(app.base, path)
  await peer.ready
  const edit = change(peer.doc, text => text.insert(0, 'сеть'))
  await app.redisCli('CONFIG', 'SET', 'maxmemory', '1')
  peer.send(UPDATE, edit)
  assert.equal((await peer.closed).code, 1013)
  await app.redisCli('CONFIG', 'SET', 'maxmemory', '0')
  const retry = new Peer(app.base, path, peer.doc)
  await retry.ready
  const observer = new Peer(app.base, path)
  await observer.ready
  assert.equal(observer.doc.getText('code').toString(), 'сеть')
  await Promise.all([retry.close(), observer.close()])
})

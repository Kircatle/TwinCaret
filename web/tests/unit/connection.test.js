import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import { Connection } from '../../src/features/collaboration/connection.js'
import * as wire from '../../src/features/collaboration/wire.js'

class Socket {
  static OPEN = 1
  static sockets = []
  sent = []
  readyState = 0
  constructor(url) { this.url = url; Socket.sockets.push(this) }
  open() { this.readyState = Socket.OPEN; this.onopen() }
  send(bytes) { this.sent.push([...bytes]) }
  deliver(kind, body) { this.onmessage({ data: wire.frame(kind, body).buffer }) }
  close(code = 1000) { this.readyState = 3; this.onclose?.({ code }) }
}

function setup(t) {
  const original = { WebSocket: globalThis.WebSocket, location: globalThis.location }
  globalThis.WebSocket = Socket
  globalThis.location = new URL('https://editor.example/s/one')
  Socket.sockets = []
  const states = []
  const replica = {
    changes: [],
    observe(edit) { this.edit = value => { this.changes.push(value); edit([value]) }; return () => {} },
    vector: () => [9], difference() { return this.changes },
    apply() {}, announce() {}, removePeers() {},
  }
  const connection = new Connection(replica, state => states.push(state))
  t.after(() => { connection.destroy(); Object.assign(globalThis, original) })
  connection.connect('/s/one')
  const socket = Socket.sockets.at(-1)
  socket.open()
  return { replica, states, connection, socket }
}

test('offline edits enter the handshake and typing during sync is sent immediately', async t => {
  const { replica, states, socket } = setup(t)
  assert.equal(socket.url.href, 'wss://editor.example/api/sessions/one/ws')
  replica.edit(11)
  assert.deepEqual(socket.sent, [[wire.VECTOR, 9]])
  socket.deliver(wire.VECTOR, [0])
  replica.edit(12)
  assert.deepEqual(socket.sent.slice(1), [[wire.SYNC_REPLY, 11], [wire.UPDATE, 12]])
  socket.deliver(wire.READY)
  socket.close(1013)
  assert.equal(states.at(-1), 'offline')
  replica.edit(13)
  await sleep(300)
  const next = Socket.sockets.at(-1)
  next.open()
  next.deliver(wire.VECTOR, [0])
  assert.deepEqual(next.sent.at(-1), [wire.SYNC_REPLY, 11, 12, 13])
  next.deliver(wire.READY)
  assert.equal(states.at(-1), 'online')
})

test('expiry stops retries, the next session gets the same editable replica', async t => {
  const { replica, states, connection, socket } = setup(t)
  socket.close(4404)
  replica.edit(23)
  await sleep(300)
  assert.equal(states.at(-1), 'expired')
  assert.equal(Socket.sockets.length, 1)
  connection.connect('/s/two')
  const next = Socket.sockets.at(-1)
  next.open()
  next.deliver(wire.VECTOR, [0])
  assert.equal(next.url.pathname, '/api/sessions/two/ws')
  assert.deepEqual(next.sent.at(-1), [wire.SYNC_REPLY, 23])
})

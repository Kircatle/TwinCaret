import test from 'node:test'
import assert from 'node:assert/strict'
import { Replica } from '../../src/features/collaboration/replica.js'

test('an unchanged remote cursor can return with the same clock on reconnect', t => {
  const local = new Replica()
  const remote = new Replica()
  t.after(() => { unsubscribe(); local.destroy(); remote.destroy() })
  let cachedPresence
  const unsubscribe = remote.observe(() => {}, bytes => { cachedPresence = bytes })
  remote.announce()
  local.acceptPresence(cachedPresence)
  assert.ok(local.awareness.getStates().has(remote.doc.clientID))
  local.removePeers()
  assert.ok(!local.awareness.getStates().has(remote.doc.clientID))
  local.acceptPresence(cachedPresence)
  assert.ok(local.awareness.getStates().has(remote.doc.clientID))
})

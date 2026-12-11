import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import test from 'node:test'
import * as Y from 'yjs'

test('JavaScript and Rust preserve concurrent Unicode inserts and deletions on v1 redelivery', () => {
  const local = new Y.Doc()
  const text = local.getText('code')
  text.insert(0, 'JS🙂!')
  text.delete(text.length - 1, 1)
  const peer = spawnSync('cargo', ['run', '--quiet', '-p', 'twincaret', '--example', 'interop_v1'], {
    cwd: new URL('../../../', import.meta.url), input: Y.encodeStateAsUpdate(local),
  })
  assert.equal(peer.status, 0, peer.stderr?.toString())
  const observer = new Y.Doc()
  Y.applyUpdate(observer, peer.stdout)
  Y.applyUpdate(local, peer.stdout)
  Y.applyUpdate(local, peer.stdout)
  assert.match(text.toString(), /^(JS🙂Rust🦀|Rust🦀JS🙂)$/u)
  assert.equal(text.toString(), observer.getText('code').toString())
})

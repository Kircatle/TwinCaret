import * as Y from 'yjs'
import * as wire from '../../src/features/collaboration/wire.js'

// Raw peer lets a test delay or repeat a specific update before it reaches Rust.
export class Peer {
  constructor(base, path, doc = new Y.Doc(), cookie) {
    this.doc = doc
    this.socket = new WebSocket(base.replace('http', 'ws') + '/api/sessions/' + path.split('/')[2] + '/ws',
      cookie && { headers: { cookie } })
    this.socket.binaryType = 'arraybuffer'
    this.closed = new Promise(resolve => this.socket.addEventListener('close', resolve, { once: true }))
    this.ready = new Promise((resolve, reject) => {
      this.socket.onopen = () => this.send(wire.VECTOR, Y.encodeStateVector(doc))
      this.socket.onmessage = ({ data }) => {
        const message = new Uint8Array(data)
        const body = message.subarray(1)
        switch (message[0]) {
          case wire.VECTOR: this.send(wire.SYNC_REPLY, Y.encodeStateAsUpdate(doc, body)); break
          case wire.SYNC_REPLY:
          case wire.UPDATE: Y.applyUpdate(doc, body); break
          case wire.READY: this.role = body[0]; resolve(); break
        }
      }
      this.closed.then(event => reject(new Error('Closed during sync: ' + event.code)))
    })
    // A test connecting to an expired link waits only for the close code.
    this.ready.catch(() => {})
  }

  send(kind, data) { this.socket.send(wire.frame(kind, data)) }
  close() { this.socket.close(); return this.closed }
}

export function change(doc, edit) {
  const vector = Y.encodeStateVector(doc)
  edit(doc.getText('code'))
  return Y.encodeStateAsUpdate(doc, vector)
}

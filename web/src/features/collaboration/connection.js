import * as wire from './wire.js'

export class Connection {
  constructor(replica, onStatus) {
    this.replica = replica
    this.onStatus = onStatus
    this.unobserve = replica.observe(
      update => this.sendLocal(wire.UPDATE, update),
      presence => this.sendLocal(wire.PRESENCE, presence),
    )
  }

  connect(path) {
    this.stop()
    this.path = path
    this.delay = 250
    this.open()
  }

  open() {
    const url = new URL('/api/sessions/' + this.path.split('/')[2] + '/ws', location.href)
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
    const socket = new WebSocket(url)
    socket.binaryType = 'arraybuffer'
    this.socket = socket
    this.exchangedVector = false
    this.onStatus('connecting')
    socket.onopen = () => this.send(wire.VECTOR, this.replica.vector())
    socket.onmessage = ({ data }) => {
      if (socket !== this.socket) return
      try { this.receive(new Uint8Array(data)) }
      catch { socket.close(4002, 'Invalid sync frame') }
    }
    socket.onclose = ({ code }) => {
      if (socket !== this.socket) return
      this.socket = null
      this.replica.removePeers()
      if (code === 4404) {
        this.onStatus('expired')
        return
      }
      this.onStatus('offline')
      this.retry = setTimeout(() => this.open(), this.delay)
      this.delay = Math.min(this.delay * 2, 5000)
    }
  }

  receive(message) {
    const body = message.subarray(1)
    switch (message[0]) {
      case wire.VECTOR:
        this.send(wire.SYNC_REPLY, this.replica.difference(body))
        this.exchangedVector = true
        break
      case wire.SYNC_REPLY:
      case wire.UPDATE:
        this.replica.apply(body)
        break
      case wire.READY:
        this.delay = 250
        this.onStatus('online', body[0] === 1)
        this.replica.announce()
        break
      case wire.PRESENCE:
        this.replica.acceptPresence(body)
        break
      case wire.LEFT: {
        const id = new DataView(body.buffer, body.byteOffset, body.byteLength).getUint32(0)
        this.replica.removePeers([id])
        break
      }
      default: throw new Error('Unknown session frame')
    }
  }

  sendLocal(kind, bytes) {
    if (this.exchangedVector) this.send(kind, bytes)
  }

  send(kind, body) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(wire.frame(kind, body))
  }

  stop() {
    clearTimeout(this.retry)
    const previous = this.socket
    this.socket = null
    this.exchangedVector = false
    if (previous) {
      previous.onopen = previous.onmessage = previous.onclose = null
      previous.close()
    }
    this.replica.removePeers()
  }

  destroy() {
    this.stop()
    this.unobserve()
  }
}

import * as wire from './wire.js'

export class Connection {
  constructor(replica, onStatus) {
    this.replica = replica
    this.onStatus = onStatus
    this.unobserve = replica.observe(
      update => this.sendLocal(wire.UPDATE, update),
    )
  }

  connect(path) {
    this.stop()
    this.path = path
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
      if (code === 4404) {
        this.onStatus('expired')
        return
      }
      this.onStatus('offline')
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
        this.onStatus('online')
        break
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
    const previous = this.socket
    this.socket = null
    this.exchangedVector = false
    if (previous) {
      previous.onopen = previous.onmessage = previous.onclose = null
      previous.close()
    }
  }

  destroy() {
    this.stop()
    this.unobserve()
  }
}

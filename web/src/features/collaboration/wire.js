// Single-byte envelope around Yjs v1 payloads. See server/src/collaboration/protocol.rs.
export const VECTOR = 0
export const SYNC_REPLY = 1
export const UPDATE = 2
export const PRESENCE = 3
export const LEFT = 4
export const READY = 5

export function frame(kind, body = new Uint8Array()) {
  const message = new Uint8Array(1 + body.length)
  message[0] = kind
  message.set(body, 1)
  return message
}

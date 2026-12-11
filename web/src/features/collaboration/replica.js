import * as Y from 'yjs'
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate, removeAwarenessStates } from 'y-protocols/awareness'

const colors = ['#9ce79a', '#e0a7f3', '#86cafa', '#ffd08a', '#fba8ad', '#8ce5d9']

// The replica belongs to the tab. A reconnect or a new session reuses it.
export class Replica {
  constructor() {
    this.doc = new Y.Doc()
    this.awareness = new Awareness(this.doc)
    const id = this.doc.clientID
    const color = colors[id % colors.length]
    this.name = 'Участник ' + id.toString(16).slice(-4)
    this.awareness.setLocalStateField('user', { name: this.name, color, colorLight: color + '38' })
  }

  vector() { return Y.encodeStateVector(this.doc) }
  difference(vector) { return Y.encodeStateAsUpdate(this.doc, vector) }
  apply(update) { Y.applyUpdate(this.doc, update, this) }

  observe(onEdit, onPresence) {
    const edit = (update, origin) => { if (origin !== this) onEdit(update) }
    const presence = ({ added, updated, removed }) => {
      if ([...added, ...updated, ...removed].includes(this.doc.clientID)) {
        onPresence(encodeAwarenessUpdate(this.awareness, [this.doc.clientID]))
      }
    }
    this.doc.on('update', edit)
    this.awareness.on('update', presence)
    return () => {
      this.doc.off('update', edit)
      this.awareness.off('update', presence)
    }
  }

  announce() {
    // A peer may have removed our old clock when the connection closed.
    this.awareness.setLocalState(this.awareness.getLocalState())
  }

  acceptPresence(body) { applyAwarenessUpdate(this.awareness, body, this) }

  removePeers(ids) {
    const peers = [...(ids ?? this.awareness.meta.keys())].filter(id => id !== this.doc.clientID)
    removeAwarenessStates(this.awareness, peers, this)
    // A fresh socket receives a presence snapshot. Unchanged remote cursors
    // can have the same clock as on the old socket and must be accepted again.
    if (!ids) for (const peer of peers) this.awareness.meta.delete(peer)
  }

  destroy() {
    this.awareness.destroy()
    this.doc.destroy()
  }
}

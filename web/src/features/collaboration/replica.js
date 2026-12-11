import * as Y from 'yjs'

export class Replica {
  constructor() {
    this.doc = new Y.Doc()
  }

  vector() { return Y.encodeStateVector(this.doc) }
  difference(vector) { return Y.encodeStateAsUpdate(this.doc, vector) }
  apply(update) { Y.applyUpdate(this.doc, update, this) }

  observe(onEdit) {
    const edit = (update, origin) => { if (origin !== this) onEdit(update) }
    this.doc.on('update', edit)
    return () => this.doc.off('update', edit)
  }

  destroy() {
    this.doc.destroy()
  }
}

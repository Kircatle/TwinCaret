import * as Y from 'yjs'

export class Replica {
  constructor() {
    this.doc = new Y.Doc()
  }

  destroy() {
    this.doc.destroy()
  }
}

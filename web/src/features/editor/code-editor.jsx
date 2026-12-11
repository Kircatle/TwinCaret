import { h } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import { EditorState } from '@codemirror/state'
import { EditorView, drawSelection, keymap, lineNumbers } from '@codemirror/view'
import { yCollab, yUndoManagerKeymap } from 'y-codemirror.next'
import './editor.css'

function mountEditor(parent, doc, awareness) {
  const text = doc.getText('code')
  return new EditorView({
    parent,
    state: EditorState.create({
      doc: text.toString(),
      extensions: [
        lineNumbers(),
        drawSelection(),
        keymap.of(yUndoManagerKeymap),
        EditorView.contentAttributes.of({ 'aria-label': 'Код сессии', spellcheck: 'false', autocapitalize: 'off' }),
        EditorView.theme({}, { dark: true }),
        yCollab(text, awareness),
      ],
    }),
  })
}

export function CodeEditor({ replica }) {
  const host = useRef(null)
  useEffect(() => {
    const view = mountEditor(host.current, replica.doc, replica.awareness)
    window.__view = view
    window.__replica = replica
    window.__marks = []
    replica.awareness.on('change', () => window.__marks.push([...replica.awareness.getStates()].map(([id,st]) => [id,st.cursor])))
    view.focus()
    return () => view.destroy()
  }, [replica])
  return <div ref={host} class="editor" />
}

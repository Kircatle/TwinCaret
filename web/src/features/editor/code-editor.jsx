import { h } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import { standardKeymap } from '@codemirror/commands'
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
        // input handler begins
        EditorView.domEventHandlers({
          beforeinput(event, view) {
            if (event.inputType !== 'insertText' || !event.cancelable || event.isComposing || view.composing || view.state.readOnly || typeof event.data !== 'string') return false
            view.dispatch(view.state.replaceSelection(event.data), { userEvent: 'input.type', scrollIntoView: true })
            return true
          },
        }),
        // input handler ends
        lineNumbers(),
        EditorView.updateListener.of(update => { if (update.docChanged || update.selectionSet) (window.__updates ??= []).push({changes:update.changes.toJSON(),selection:update.state.selection.toJSON(), user:update.transactions.map(t=>t.isUserEvent('select')?'select':t.isUserEvent('input')?'input':'other')}) }),
        drawSelection(),
        keymap.of([...yUndoManagerKeymap, ...standardKeymap]),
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

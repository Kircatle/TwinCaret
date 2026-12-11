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
        lineNumbers(),
        drawSelection(),
        keymap.of([...yUndoManagerKeymap, ...standardKeymap]),
        EditorView.domEventHandlers({
          beforeinput(event, view) {
            if (event.inputType !== 'insertText' || typeof event.data !== 'string' || !event.cancelable ||
                event.isComposing || view.composing || view.state.readOnly) return false
            // Cursor labels are inline widgets. Apply typing to the document selection before the browser edits their DOM.
            view.dispatch(view.state.replaceSelection(event.data), { userEvent: 'input.type', scrollIntoView: true })
            return true
          },
        }),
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
    view.focus()
    return () => view.destroy()
  }, [replica])
  return <div ref={host} class="editor" />
}

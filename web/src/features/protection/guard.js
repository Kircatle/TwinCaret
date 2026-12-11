const modifiers = new Set(['Alt', 'AltGraph', 'CapsLock', 'Control', 'Fn', 'Meta', 'OS', 'Shift'])

// Capture-phase listeners cancel events before CodeMirror's clipboard and drag handlers see them.
export function guardContent(view, { onBlocked, onCover }) {
  let focused = view.document.hasFocus()
  let capturing = false
  let covered
  const cover = () => {
    const next = !focused || capturing
    if (next !== covered) onCover(covered = next)
  }
  const block = event => {
    if (event.target?.closest?.('input, textarea')) return
    event.preventDefault()
    onBlocked()
  }
  const keydown = event => {
    // The system consumes the last key of a screenshot shortcut, so any other key that arrives means none started.
    if (event.key === 'PrintScreen' || (modifiers.has(event.key) && event.metaKey && event.shiftKey)) capturing = true
    else if (!modifiers.has(event.key)) capturing = false
    cover()
    if ((event.ctrlKey || event.metaKey) && (event.code === 'KeyP' || event.code === 'KeyS')) {
      event.preventDefault()
      onBlocked()
    }
  }
  // Releasing the modifiers does not uncover the code: macOS finishes a region capture after that.
  const keyup = event => {
    if (event.key !== 'PrintScreen') return
    capturing = true
    cover()
    view.navigator.clipboard?.writeText('').catch(() => {})
  }
  const pointer = event => {
    if (!capturing || (event.metaKey && event.shiftKey)) return
    capturing = false
    cover()
  }
  const focus = event => {
    if (event.target !== view) return
    focused = event.type === 'focus'
    cover()
  }
  const captured = [['copy', block], ['cut', block], ['dragstart', block], ['contextmenu', block],
    ['keydown', keydown], ['keyup', keyup], ['pointerdown', pointer], ['pointermove', pointer]]
  for (const [type, listener] of captured) view.addEventListener(type, listener, { capture: true })
  view.addEventListener('focus', focus)
  view.addEventListener('blur', focus)
  cover()
  return () => {
    for (const [type, listener] of captured) view.removeEventListener(type, listener, { capture: true })
    view.removeEventListener('focus', focus)
    view.removeEventListener('blur', focus)
  }
}

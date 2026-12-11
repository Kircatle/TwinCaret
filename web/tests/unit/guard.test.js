import test from 'node:test'
import assert from 'node:assert/strict'
import { guardContent } from '../../src/features/protection/guard.js'

function guarded(t, { focused = true } = {}) {
  const view = new EventTarget()
  const clipboard = []
  view.document = { hasFocus: () => focused }
  view.navigator = { clipboard: { writeText: async text => { clipboard.push(text) } } }
  const blocked = []
  const covers = []
  const release = guardContent(view, { onBlocked: () => blocked.push(true), onCover: value => covers.push(value) })
  t.after(release)
  const fire = (type, init = {}, target) => {
    const event = Object.assign(new Event(type, { cancelable: true }), init)
    if (target) Object.defineProperty(event, 'target', { value: target })
    view.dispatchEvent(event)
    return event.defaultPrevented
  }
  return { blocked, clipboard, covered: () => covers.at(-1), fire, release }
}

test('clipboard, drag, menu, print and save events are canceled outside form fields', t => {
  const { blocked, fire } = guarded(t)
  const editor = { closest: () => null }
  const field = { closest: selector => selector === 'input, textarea' ? field : null }
  for (const type of ['copy', 'cut', 'dragstart', 'contextmenu']) {
    assert.equal(fire(type, {}, editor), true, type)
    assert.equal(fire(type, {}, field), false, type + ' in a form field')
  }
  assert.equal(fire('keydown', { code: 'KeyP', key: 'з', ctrlKey: true }), true)
  assert.equal(fire('keydown', { code: 'KeyS', key: 's', metaKey: true }, field), true)
  assert.equal(fire('keydown', { code: 'KeyS', key: 's' }), false)
  assert.equal(fire('keydown', { code: 'KeyC', key: 'c', ctrlKey: true }), false)
  assert.equal(blocked.length, 6)
})

test('the code is covered while the window itself is out of focus', t => {
  const { covered, fire } = guarded(t, { focused: false })
  assert.equal(covered(), true)
  fire('focus')
  assert.equal(covered(), false)
  fire('blur', {}, { closest: () => null })
  assert.equal(covered(), false, 'an element losing focus')
  fire('blur')
  assert.equal(covered(), true)
  fire('focus')
  assert.equal(covered(), false)
})

test('screenshot shortcuts cover the code until the next ordinary input', t => {
  const { covered, clipboard, fire } = guarded(t)
  assert.equal(covered(), false)
  fire('keydown', { key: 'Meta', metaKey: true })
  assert.equal(covered(), false)
  fire('keydown', { key: 'Shift', metaKey: true, shiftKey: true })
  assert.equal(covered(), true)
  fire('keyup', { key: 'Shift', metaKey: true })
  fire('keyup', { key: 'Meta' })
  fire('pointermove', { metaKey: true, shiftKey: true })
  assert.equal(covered(), true, 'modifiers released while the system captures a region')
  fire('pointermove')
  assert.equal(covered(), false)

  fire('keydown', { key: 'Shift', shiftKey: true })
  fire('keydown', { key: 'Meta', metaKey: true, shiftKey: true })
  assert.equal(covered(), true)
  fire('keydown', { key: 'ArrowLeft', metaKey: true, shiftKey: true })
  assert.equal(covered(), false, 'an editing shortcut reached the page')
  fire('keydown', { key: 'Control', ctrlKey: true })
  fire('keydown', { key: 'Shift', ctrlKey: true, shiftKey: true })
  assert.equal(covered(), false)

  fire('keyup', { key: 'PrintScreen' })
  assert.equal(covered(), true)
  assert.deepEqual(clipboard, [''])
  fire('pointerdown')
  assert.equal(covered(), false)
  fire('keydown', { key: 'PrintScreen' })
  assert.equal(covered(), true)
})

test('releasing the guard restores default handling', t => {
  const { fire, release } = guarded(t)
  release()
  assert.equal(fire('copy'), false)
  assert.equal(fire('keydown', { code: 'KeyP', ctrlKey: true }), false)
})

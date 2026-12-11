import assert from 'node:assert/strict'
import test from 'node:test'
import { chromium } from 'playwright'
import { service, until } from '../support/service.js'
import { frontend } from '../support/frontend.js'
import { UPDATE } from '../../src/features/collaboration/wire.js'

async function browserFor(t) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
  t.after(() => browser.close())
  return browser
}

const creatorLabel = 'Вы создатель сессии'
const guestLabel = 'Вы гость: код защищён от копирования'

// Tabs that share a context share the creator cookie.
async function participant(browser, context) {
  context ??= await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await context.newPage()
  let offline = false
  let link
  let buffered = null
  await page.routeWebSocket('**/api/sessions/*/ws', route => {
    if (offline) { route.close({ code: 4001 }); return }
    const server = route.connectToServer()
    link = { route, server }
    route.onMessage(message => {
      if (buffered && message[0] === UPDATE) buffered.push(message)
      else server.send(message)
    })
  })
  const editor = page.getByRole('textbox', { name: 'Код сессии' })
  return {
    page, context, editor,
    async open(url) { await page.goto(url); await editor.waitFor() },
    async type(text) { await editor.focus(); await page.keyboard.insertText(text) },
    async text() {
      return page.locator('.cm-content .cm-line').evaluateAll(lines => lines.map(line => {
        const clone = line.cloneNode(true)
        for (const widget of clone.querySelectorAll('.cm-ySelectionCaret, .cm-widgetBuffer')) widget.remove()
        return clone.textContent
      }).join('\n'))
    },
    hold() { buffered = [] },
    release() { for (const message of buffered) link.server.send(message); buffered = null },
    async disconnect() {
      offline = true
      await Promise.all([link.server.close({ code: 4001 }), link.route.close({ code: 4001 })])
    },
    resume() { offline = false },
  }
}

test('three browsers share a document, cursors, selections and concurrent offline edits', async t => {
  const app = await service(t)
  await app.stopApp()
  const site = await frontend(t, app.base)
  const browser = await browserFor(t)
  const [owner, a, b] = await Promise.all(Array.from({ length: 3 }, () => participant(browser)))
  await owner.page.goto(site)
  const create = owner.page.getByRole('button', { name: 'Создать сессию' })
  await create.waitFor()
  await app.startApp()
  await create.click()
  await owner.editor.waitFor()
  await owner.page.evaluate(() => navigator.clipboard.writeText('one\n  two\nthree'))
  await owner.editor.press('ControlOrMeta+v')
  await until(async () => (await owner.page.locator('.cm-lineNumbers .cm-gutterElement').allTextContents()).includes('3'))
  await owner.editor.press('ControlOrMeta+a')
  await owner.editor.press('ControlOrMeta+c')
  assert.equal(await owner.page.evaluate(() => navigator.clipboard.readText()), 'one\n  two\nthree')
  await owner.type('word')
  await until(async () => !(await owner.page.locator('.cm-lineNumbers .cm-gutterElement').allTextContents()).includes('3'))
  await owner.page.getByRole('button', { name: 'Поделиться' }).click()
  const url = await owner.page.evaluate(() => navigator.clipboard.readText())
  assert.equal(url, owner.page.url())
  assert.equal(new URL(url).origin, site)
  await Promise.all([a.open(url), b.open(url)])
  await until(async () => (await a.text()) === 'word' && (await b.text()) === 'word')
  await owner.page.locator('h1').click()

  await a.editor.press('ControlOrMeta+a')
  await until(async () => (await b.page.locator('.cm-ySelection').allTextContents()).join('') === 'word', 'remote selection')
  await b.editor.press('ControlOrMeta+a')
  await b.editor.press('ArrowLeft')
  await b.type('before\n')
  await until(async () => (await b.text()) === 'before\nword' &&
    (await b.page.locator('.cm-ySelection').allTextContents()).join('') === 'word', 'selection follows the word')
  await a.editor.press('ArrowRight')
  await until(async () => (await b.page.locator('.cm-ySelectionCaret').count()) > 0 &&
    (await b.page.locator('.cm-ySelection').count()) === 0, 'selection collapsed to remote cursor')
  await b.editor.press('ControlOrMeta+a')
  await b.type('word')
  await until(async () => (await a.text()) === 'word' && (await b.text()) === 'word', 'replacement excludes cursor labels')
  // Both editors start from the same position; hold outbound edits until both have typed.
  for (const user of [a, b]) {
    await user.editor.press('ControlOrMeta+a')
    await user.editor.press('ArrowLeft')
    user.hold()
  }
  await Promise.all([a.type('A'), b.type('B')])
  a.release()
  b.release()
  await until(async () => (await a.text()) === (await b.text()) && /^(AB|BA)word$/.test(await a.text()), 'simultaneous inserts')
  await until(async () => (await owner.text()) === (await a.text()), 'creator sees both insertions')
  await owner.context.close()

  await a.disconnect()
  await a.type('offline')
  await until(async () => (await b.page.locator('.cm-ySelectionCaret').count()) === 0, 'departed cursor removed')
  await b.type('online')
  a.resume()
  await until(async () => {
    const text = await a.text()
    return text === await b.text() && text.includes('offline') && text.includes('online')
  }, 'offline merge')
  for (const user of [a, b]) {
    await user.editor.focus()
    await until(async () => await user.page.locator('.cm-ySelectionCaret').count() === 1, 'remote cursor after reconnect')
  }

  await a.disconnect()
  await a.type('discard-on-reload')
  await a.page.reload()
  a.resume()
  await a.editor.waitFor()
  assert.equal(await a.text(), await b.text())
  assert.ok(!(await a.text()).includes('discard-on-reload'))
})

async function canceled(user, kind, type, init = {}) {
  return user.page.evaluate(({ kind, type, init }) => {
    const event = new window[kind](type, { bubbles: true, cancelable: true, ...init })
    document.querySelector('.cm-content').dispatchEvent(event)
    return event.defaultPrevented
  }, { kind, type, init })
}

test('guests cannot copy, print, or capture the code while the creator can', async t => {
  const app = await service(t)
  const site = await frontend(t, app.base)
  const browser = await browserFor(t)
  const [owner, guest] = await Promise.all([participant(browser), participant(browser)])
  await owner.page.goto(site)
  await owner.page.getByRole('button', { name: 'Создать сессию' }).click()
  await owner.editor.waitFor()
  await owner.type('secret()')
  const url = owner.page.url()
  await guest.open(url)
  await until(async () => (await guest.text()) === 'secret()', 'guest sync')
  await guest.page.getByText(guestLabel).waitFor()
  const clipboard = user => user.page.evaluate(() => navigator.clipboard.readText())

  const caretLabel = owner.page.locator('.cm-ySelectionInfo')
  await until(async () => (await caretLabel.count()) === 1, 'guest cursor at the creator')
  const watermark = await guest.page.locator('.watermark')
    .evaluate(node => decodeURIComponent(getComputedStyle(node).backgroundImage))
  const session = new URL(url).pathname.split('/')[2]
  assert.ok(watermark.includes(`${await caretLabel.textContent()} · ${session.slice(0, 8)} · `), watermark)
  assert.equal(await owner.page.locator('.watermark').count(), 0)

  await guest.page.evaluate(() => navigator.clipboard.writeText('sentinel'))
  await guest.editor.click()
  await guest.editor.press('ControlOrMeta+a')
  await guest.editor.press('ControlOrMeta+c')
  await guest.page.getByText('Копировать код может только создатель сессии.').waitFor()
  await guest.editor.press('ControlOrMeta+x')
  await guest.editor.press('ArrowRight')
  await guest.editor.press('ControlOrMeta+c')
  assert.equal(await clipboard(guest), 'sentinel')
  assert.equal(await guest.text(), 'secret()')
  for (const user of [guest, owner]) {
    const restricted = user === guest
    assert.equal(await canceled(user, 'DragEvent', 'dragstart'), restricted)
    assert.equal(await canceled(user, 'MouseEvent', 'contextmenu'), restricted)
    // CodeMirror binds Ctrl+P on macOS, so print uses Meta here.
    assert.equal(await canceled(user, 'KeyboardEvent', 'keydown', { key: 'p', code: 'KeyP', metaKey: true }), restricted)
    assert.equal(await canceled(user, 'KeyboardEvent', 'keydown', { key: 'ы', code: 'KeyS', ctrlKey: true }), restricted)
    await user.page.emulateMedia({ media: 'print' })
    assert.equal(await user.page.locator('.cm-content').isVisible(), !restricted)
    const notice = await user.page.locator('.editor-frame').evaluate(node => getComputedStyle(node, '::after').content)
    assert.equal(notice.includes('Печать кода доступна только создателю сессии.'), restricted)
    await user.page.emulateMedia({ media: 'screen' })
  }

  await guest.page.evaluate(() => navigator.clipboard.writeText('+pasted'))
  await guest.editor.press('ControlOrMeta+v')
  await guest.type('!')
  await until(async () => (await owner.text()) === 'secret()+pasted!', 'guest edits reach the creator')
  await owner.editor.press('ControlOrMeta+a')
  await owner.editor.press('ControlOrMeta+c')
  assert.equal(await clipboard(owner), 'secret()+pasted!')

  const cover = user => user.page.locator('.capture-cover')
  for (const user of [owner, guest]) await user.page.evaluate(() => window.dispatchEvent(new FocusEvent('blur')))
  await cover(guest).waitFor()
  assert.equal(await cover(owner).count(), 0)
  for (const user of [owner, guest]) await user.page.evaluate(() => window.dispatchEvent(new FocusEvent('focus')))
  await cover(guest).waitFor({ state: 'detached' })
  for (const user of [owner, guest]) {
    await user.page.keyboard.down('Meta')
    await user.page.keyboard.down('Shift')
  }
  await cover(guest).waitFor()
  assert.equal(await cover(owner).count(), 0)
  for (const user of [owner, guest]) {
    await user.page.keyboard.up('Shift')
    await user.page.keyboard.up('Meta')
  }
  assert.equal(await cover(guest).count(), 1)
  await guest.page.mouse.move(5, 5)
  await cover(guest).waitFor({ state: 'detached' })

  await guest.page.evaluate(() => navigator.clipboard.writeText('capture'))
  await guest.page.keyboard.press('PrintScreen')
  await cover(guest).waitFor()
  await until(async () => (await clipboard(guest)) === '', 'clipboard replaced after Print Screen')
  assert.equal(await guest.page.evaluate(() => document.activeElement.classList.contains('cm-content')), true)
  await guest.editor.press('End')
  await cover(guest).waitFor({ state: 'detached' })
  await guest.type('?')
  await until(async () => (await owner.text()) === 'secret()+pasted!?', 'typing after the cover')
})

test('the creator role survives reloads and second tabs but returns restrictions without the cookie', async t => {
  const app = await service(t)
  const site = await frontend(t, app.base)
  const browser = await browserFor(t)
  const owner = await participant(browser)
  await owner.page.goto(site)
  await owner.page.getByRole('button', { name: 'Создать сессию' }).click()
  await owner.editor.waitFor()
  await owner.page.reload()
  await owner.editor.waitFor()
  const tab = await participant(browser, owner.context)
  await tab.open(owner.page.url())
  for (const user of [owner, tab]) {
    await user.page.getByText(creatorLabel).waitFor()
    assert.equal(await user.page.locator('.watermark').count(), 0)
  }

  await owner.context.clearCookies()
  await owner.disconnect()
  owner.resume()
  await owner.page.getByText(guestLabel).waitFor()
  await owner.page.locator('.watermark').waitFor()
  await owner.editor.press('ControlOrMeta+a')
  await owner.editor.press('ControlOrMeta+c')
  await owner.page.getByText('Копировать код может только создатель сессии.').waitFor()
})

test('only the creator carries expired code into new sessions, independently from each tab', async t => {
  const app = await service(t, 2)
  const site = await frontend(t, app.base)
  const browser = await browserFor(t)
  const a = await participant(browser)
  const [b, guest, visitor] = await Promise.all([participant(browser, a.context), participant(browser), participant(browser)])
  await a.page.goto(site)
  await a.page.getByRole('button', { name: 'Создать сессию' }).click()
  await a.editor.waitFor()
  const oldUrl = a.page.url()
  const path = new URL(oldUrl).pathname
  await Promise.all([b.open(oldUrl), guest.open(oldUrl)])
  await Promise.all([a.page.getByText(creatorLabel).waitFor(), b.page.getByText(creatorLabel).waitFor(),
    guest.page.getByText(guestLabel).waitFor()])
  await Promise.all([a.disconnect(), b.disconnect(), guest.disconnect()])
  await a.type('alpha')
  await b.type('bravo')
  await guest.type('gamma')
  await until(async () => await app.redisCli('EXISTS', app.key(path)) === '0', 'old session expiry')
  for (const user of [a, b, guest]) user.resume()
  const fork = user => user.page.getByRole('button', { name: 'Создать новую сессию с этим кодом' })
  await Promise.all([fork(a).waitFor(), fork(b).waitFor()])
  await guest.page.getByText('Продолжить работу с этим кодом может только создатель сессии.').waitFor()
  assert.equal(await fork(guest).count(), 0)
  await guest.type('!')
  assert.equal(await guest.text(), 'gamma!')

  await a.page.route('**/api/sessions', route => route.abort(), { times: 1 })
  await fork(a).click()
  await a.page.getByRole('alert').waitFor()
  assert.equal(await a.text(), 'alpha')

  let release
  const pending = new Promise(resolve => { release = resolve })
  let arrived
  const started = new Promise(resolve => { arrived = resolve })
  await a.page.route('**/api/sessions', async route => { arrived(); await pending; await route.continue() }, { times: 1 })
  await fork(a).click()
  await started
  await a.type('-late')
  release()
  await fork(b).click()
  await until(() => a.page.url() !== oldUrl && b.page.url() !== oldUrl, 'new links')
  for (const user of [a, b]) {
    await user.page.getByText('На связи', { exact: true }).waitFor()
    await user.page.getByText(creatorLabel).waitFor()
  }
  assert.notEqual(a.page.url(), b.page.url())
  await visitor.open(a.page.url())
  await until(async () => (await visitor.text()) === 'alpha-late', 'all fork edits')
  await visitor.page.getByText(guestLabel).waitFor()
  await visitor.open(b.page.url())
  assert.equal(await visitor.text(), 'bravo')
  await visitor.page.goto(oldUrl)
  await visitor.page.getByText('Сессия завершена', { exact: true }).waitFor()
  assert.equal(await visitor.editor.count(), 0)
})

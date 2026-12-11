import assert from 'node:assert/strict'
import test from 'node:test'
import { chromium } from 'playwright'
import { service, until as waitCondition } from '../support/service.js'
import { frontend } from '../support/frontend.js'
import { UPDATE } from '../../src/features/collaboration/wire.js'

const pages = []
async function until(fn, label) {
  try { await waitCondition(fn, label) }
  catch (error) {
    for (const page of pages.filter(p => !p.isClosed())) {
      console.log('Peer snapshot', label, JSON.stringify(await page.evaluate(() => ({
        sel: window.__view?.state.selection.toJSON(), native: window.getSelection()?.toString(),
        text:window.__view?.state.doc.toString(), localID:window.__replica?.doc.clientID,
        states: [...(window.__replica?.awareness.getStates() ?? [])],
        updates: window.__updates?.slice(-25), caret:document.querySelectorAll('.cm-ySelectionCaret').length,
        selections: Array.from(document.querySelectorAll('.cm-ySelection'), e=>e.textContent),
        status:document.querySelector('[role=status]')?.textContent
      }))))
    }
    throw error
  }
}

async function browserFor(t) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
  t.after(() => browser.close())
  return browser
}

async function participant(browser) {
  const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await context.newPage()
  pages.push(page)
  page.on('console', msg => { if (['warning','error'].includes(msg.type())) console.log('Browser:', msg.text()) })
  page.on('pageerror', error => console.log('Page error', String(error)))
  let offline = false
  let link
  let buffered = null
  await context.routeWebSocket('**/api/sessions/*/ws', route => {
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
    .catch(async error => {
      for (const peer of [a, b]) {
        t.diagnostic(JSON.stringify(await peer.editor.evaluate(el => ({
          states: [...window.__replica.awareness.getStates()], localID:window.__replica.doc.clientID, sel:window.__view.state.selection.toJSON(), awarenessLog:window.__marks.slice(-12), html: el.innerHTML, selected: window.getSelection()?.toString(),
          status: document.querySelector('[role=status]')?.textContent, focused: document.activeElement === el,
        }))))
      }
      throw error
    })
  await a.editor.press('ArrowRight')
  await until(async () => (await b.page.locator('.cm-ySelectionCaret').count()) > 0 &&
    (await b.page.locator('.cm-ySelection').count()) === 0, 'selection collapsed to remote cursor')
  await b.editor.press('ControlOrMeta+a')
  await b.type('word')
  await until(async () => (await a.text()) === 'word', 'editor reset')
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

test('expired editors can fork independently, including edits made during creation', async t => {
  const app = await service(t, 2)
  const site = await frontend(t, app.base)
  const browser = await browserFor(t)
  const [a, b, visitor] = await Promise.all(Array.from({ length: 3 }, () => participant(browser)))
  const path = await app.create()
  const oldUrl = site + path
  await Promise.all([a.open(oldUrl), b.open(oldUrl)])
  await Promise.all([a.disconnect(), b.disconnect()])
  await a.type('alpha')
  await b.type('bravo')
  await until(async () => await app.redisCli('EXISTS', app.key(path)) === '0', 'old session expiry')
  a.resume()
  b.resume()
  const fork = user => user.page.getByRole('button', { name: 'Создать новую сессию с этим кодом' })
  await Promise.all([fork(a).waitFor(), fork(b).waitFor()])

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
  await a.page.getByText('На связи', { exact: true }).waitFor()
  assert.notEqual(a.page.url(), b.page.url())
  await visitor.open(a.page.url())
  await until(async () => (await visitor.text()) === 'alpha-late', 'all fork edits')
  await visitor.open(b.page.url())
  assert.equal(await visitor.text(), 'bravo')
  await visitor.page.goto(oldUrl)
  await visitor.page.getByText('Сессия завершена', { exact: true }).waitFor()
  assert.equal(await visitor.editor.count(), 0)
})

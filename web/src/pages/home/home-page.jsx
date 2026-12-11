import { h } from 'preact'
import { useState } from 'preact/hooks'
import { createSession } from '../../features/sessions/api.js'
import { Brand } from '../../ui/brand.jsx'
import './home.css'

export function HomePage() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function create() {
    setBusy(true)
    setError('')
    try {
      location.assign(await createSession())
    } catch {
      setError('Не удалось создать сессию. Проверьте соединение и попробуйте ещё раз.')
      setBusy(false)
    }
  }

  return <div class="home">
    <header class="top"><Brand /></header>
    <main class="intro">
      <div class="intro-copy">
        <h1>Пишите код<br/><em>вместе.</em></h1>
        <p>Один редактор для всех. Создайте сессию и отправьте ссылку тем, с кем хотите писать код.</p>
        <button onClick={create} disabled={busy}>{busy ? 'Создаём…' : 'Создать сессию'} <span aria-hidden="true">↗</span></button>
        {error && <p role="alert">{error}</p>}
      </div>
      <div class="sample" aria-hidden="true">
        <div class="sample-title">код.txt</div>
        <pre><i>1</i>function hello(name) {'{'}{'\n'}<i>2</i>  return <b>name</b><span class="caret" />{'\n'}<i>3</i>{'}'}{'\n'}<i>4</i>{'\n'}<i>5</i>hello(<span class="selection">'мир'</span>)</pre>
      </div>
    </main>
    <footer>Сессия живёт ещё 30 минут после ухода последнего участника.</footer>
  </div>
}

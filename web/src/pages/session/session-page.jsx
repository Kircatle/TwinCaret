import { h } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { Brand } from '../../ui/brand.jsx'
import { CodeEditor } from '../../features/editor/code-editor.jsx'
import { useSession } from '../../features/sessions/use-session.js'
import './session.css'

const statusLabels = { connecting: 'Подключение…', online: 'На связи', offline: 'Нет связи', expired: 'Сессия завершена' }

export function SessionPage() {
  const { status, people, replica, fork } = useSession()
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [manualLink, setManualLink] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  async function share() {
    try {
      await navigator.clipboard.writeText(location.href)
      setCopied(true)
    } catch {
      setManualLink(true)
    }
  }

  async function recover() {
    setBusy(true)
    setError('')
    try {
      await fork()
      setManualLink(false)
    } catch {
      setError('Не удалось создать сессию. Текст остался в редакторе.')
    } finally {
      setBusy(false)
    }
  }

  return <div class="workspace">
    <header class="top"><Brand />
      {replica && status !== 'expired' && <button onClick={share}>{copied ? 'Ссылка скопирована' : 'Поделиться'} <span aria-hidden="true">↗</span></button>}
    </header>
    {manualLink && status !== 'expired' && <label class="notice">Ссылка на сессию <input readOnly value={location.href} onFocus={event => event.target.select()}/></label>}
    <main class="room">
      <div class="toolbar"><h1>Код сессии</h1><div class={'status ' + status} role="status"><i/>{statusLabels[status]}</div></div>
      {replica && (status === 'offline' || status === 'connecting') && <p class="notice">Можно продолжать писать. Пока связь восстанавливается, новые правки хранятся в этой вкладке.</p>}
      {status === 'expired' && <div class="notice">
        {replica ? <button onClick={recover} disabled={busy}>{busy ? 'Создаём…' : 'Создать новую сессию с этим кодом'}</button> : <a href="/">Создать сессию</a>}
      </div>}
      {error && <p role="alert" class="notice">{error}</p>}
      {replica && <CodeEditor replica={replica} />}
      {!replica && status !== 'expired' && <p class="notice">Ожидаем документ…</p>}
    </main>
    {replica && <footer><span>Обычный текст</span><span>{status === 'online' ? 'Участников онлайн · ' + people : 'Текст открыт в этой вкладке'}</span></footer>}
  </div>
}

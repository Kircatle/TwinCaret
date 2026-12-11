import { h } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { CodeEditor } from '../../features/editor/code-editor.jsx'
import { Brand } from '../../ui/brand.jsx'
import { useSession } from '../../features/sessions/use-session.js'
import './session.css'

const statusLabels = { connecting: 'Подключение…', online: 'На связи', offline: 'Нет связи', expired: 'Сессия завершена' }

export function SessionPage() {
  const { status, people, replica } = useSession()
  const [copied, setCopied] = useState(false)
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

  return <div class="workspace">
    <header class="top"><Brand />
      {replica && status !== 'expired' && <button onClick={share}>{copied ? 'Ссылка скопирована' : 'Поделиться'} <span aria-hidden="true">↗</span></button>}
    </header>
    {manualLink && status !== 'expired' && <label class="notice">Ссылка на сессию <input readOnly value={location.href} onFocus={event => event.target.select()}/></label>}
    <main class="room">
      <div class="toolbar"><h1>Код сессии</h1><div class={'status ' + status} role="status"><i/>{statusLabels[status]}</div></div>
      {replica && (status === 'offline' || status === 'connecting') && <p class="notice">Можно продолжать писать. Пока связь восстанавливается, новые правки хранятся в этой вкладке.</p>}
      {status === 'expired' && !replica && <a href="/">Создать сессию</a>}
      {replica && <CodeEditor replica={replica} />}
      {!replica && status !== 'expired' && <p class="notice">Ожидаем документ…</p>}
    </main>
    {replica && <footer><span>Обычный текст</span><span>{status === 'online' ? 'Участников онлайн · ' + people : 'Текст открыт в этой вкладке'}</span></footer>}
  </div>
}

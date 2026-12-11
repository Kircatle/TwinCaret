import { h } from 'preact'
import { useLayoutEffect, useState } from 'preact/hooks'
import { guardContent } from './guard.js'
import { Watermark } from './watermark.jsx'
import './protection.css'

function useGuard(active) {
  const [covered, setCovered] = useState(false)
  const [warned, setWarned] = useState(false)
  useLayoutEffect(() => {
    if (!active) return
    let timer
    const release = guardContent(window, {
      onCover: setCovered,
      onBlocked() {
        setWarned(true)
        clearTimeout(timer)
        timer = setTimeout(() => setWarned(false), 2500)
      },
    })
    return () => {
      release()
      clearTimeout(timer)
      setCovered(false)
      setWarned(false)
    }
  }, [active])
  return { covered, warned }
}

export function ProtectedFrame({ guest, label, session, children }) {
  const { covered, warned } = useGuard(guest)
  return <div class={guest ? 'editor-frame protected' : 'editor-frame'}>
    {children}
    {guest && <Watermark label={label} session={session} />}
    {guest && covered && <div class="capture-cover">Код скрыт от снимков и демонстрации экрана. Вернитесь в редактор, чтобы продолжить.</div>}
    {guest && warned && <p class="protection-toast" role="status">Копировать код может только создатель сессии.</p>}
  </div>
}

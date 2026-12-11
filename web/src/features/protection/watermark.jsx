import { h } from 'preact'
import { useEffect, useState } from 'preact/hooks'

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;' }

function tile(text) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="440" height="220">' +
    '<text x="220" y="110" text-anchor="middle" transform="rotate(-24 220 110)" fill="#f1f6ef" fill-opacity=".1" ' +
    'font-family="IBM Plex Mono, ui-monospace, monospace" font-size="13">' +
    text.replace(/[&<>]/g, char => entities[char]) + '</text></svg>'
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

export function Watermark({ label, session }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(timer)
  }, [])
  const time = now.toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' })
  return <div class="watermark" aria-hidden="true" style={{ backgroundImage: tile([label, session.slice(0, 8), time].join(' · ')) }} />
}

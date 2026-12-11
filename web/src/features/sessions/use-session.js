import { useEffect, useState } from 'preact/hooks'

export function useSession() {
  const [status, setStatus] = useState('connecting')
  useEffect(() => {
    const url = new URL('/api/sessions/' + location.pathname.split('/')[2] + '/ws', location.href)
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
    const socket = new WebSocket(url)
    socket.onmessage = () => setStatus('online')
    socket.onclose = event => setStatus(event.code === 4404 ? 'expired' : 'offline')
    return () => socket.close()
  }, [])
  return { status }
}

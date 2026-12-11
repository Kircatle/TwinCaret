import { useEffect, useState } from 'preact/hooks'

import { Replica } from '../collaboration/replica.js'

export function useSession() {
  const [status, setStatus] = useState('connecting')
  const [replica, setReplica] = useState(null)
  useEffect(() => {
    const local = new Replica()
    const url = new URL('/api/sessions/' + location.pathname.split('/')[2] + '/ws', location.href)
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
    const socket = new WebSocket(url)
    socket.onmessage = () => { setStatus('online'); setReplica(local) }
    socket.onclose = event => setStatus(event.code === 4404 ? 'expired' : 'offline')
    return () => { socket.close(); local.destroy() }
  }, [])
  return { status, replica }
}

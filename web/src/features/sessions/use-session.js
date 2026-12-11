import { useEffect, useState } from 'preact/hooks'
import { Connection } from '../collaboration/connection.js'
import { Replica } from '../collaboration/replica.js'

export function useSession() {
  const [status, setStatus] = useState('connecting')
  const [replicaForEditor, setReplicaForEditor] = useState(null)

  useEffect(() => {
    const replica = new Replica()
    const connection = new Connection(replica, next => {
      setStatus(next)
      if (next === 'expired') setReplicaForEditor(null)
      if (next === 'online') setReplicaForEditor(replica)
    })
    const reconnect = () => connection.connect(location.pathname)
    const pause = () => connection.stop()
    reconnect()
    window.addEventListener('pagehide', pause)
    const restore = event => { if (event.persisted) reconnect() }
    window.addEventListener('pageshow', restore)
    return () => {
      window.removeEventListener('pagehide', pause)
      window.removeEventListener('pageshow', restore)
      connection.destroy()
      replica.destroy()
    }
  }, [])

  return { status, replica: replicaForEditor }
}

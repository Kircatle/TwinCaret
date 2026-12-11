import { useEffect, useState } from 'preact/hooks'
import { Connection } from '../collaboration/connection.js'
import { Replica } from '../collaboration/replica.js'

export function useSession() {
  const [status, setStatus] = useState('connecting')
  const [replicaForEditor, setReplicaForEditor] = useState(null)
  const [people, setPeople] = useState(1)

  useEffect(() => {
    const replica = new Replica()
    const { awareness } = replica
    const refreshPeople = () => setPeople(awareness.getStates().size)
    awareness.on('change', refreshPeople)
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
      awareness.off('change', refreshPeople)
      replica.destroy()
    }
  }, [])

  return { status, people, replica: replicaForEditor }
}

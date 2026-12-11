import { useEffect, useRef, useState } from 'preact/hooks'
import { Connection } from '../collaboration/connection.js'
import { Replica } from '../collaboration/replica.js'
import { createSession } from './api.js'

export function useSession() {
  const session = useRef(null)
  const [status, setStatus] = useState('connecting')
  const [replicaForEditor, setReplicaForEditor] = useState(null)
  const [people, setPeople] = useState(1)
  const [creator, setCreator] = useState(false)

  useEffect(() => {
    const replica = new Replica()
    const { awareness } = replica
    const refreshPeople = () => setPeople(awareness.getStates().size)
    awareness.on('change', refreshPeople)
    const connection = new Connection(replica, (next, isCreator) => {
      setStatus(next)
      if (next === 'online') {
        setCreator(isCreator)
        setReplicaForEditor(replica)
      }
    })
    session.current = { replica, connection }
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

  async function fork() {
    const { replica, connection } = session.current
    const path = await createSession(replica.difference())
    history.replaceState(null, '', path)
    connection.connect(path)
  }

  return { status, people, replica: replicaForEditor, creator, fork }
}

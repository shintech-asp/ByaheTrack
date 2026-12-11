import { useEffect } from 'react'
import { Navigate } from 'react-router-dom'
import { useSession } from '../session'

/** Deep link used by the website's "Suggest a route" button: switches to the contributor role and opens the route builder. */
export default function Suggest() {
  const { session, update } = useSession()
  useEffect(() => {
    if (session.role !== 'contributor') update({ role: 'contributor' })
  }, [session.role, update])
  return session.role === 'contributor' ? <Navigate to="/builder/new" replace /> : null
}

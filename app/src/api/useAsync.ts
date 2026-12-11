import { useCallback, useEffect, useState } from 'react'
import { useDbVersion } from '../data/db'

interface State<T> {
  data: T | undefined
  loading: boolean
  error: Error | undefined
}

/** Runs an API call, re-runs it when deps or the mock database change, and keeps old data while reloading. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): State<T> & { reload: () => void } {
  const version = useDbVersion()
  const [nonce, setNonce] = useState(0)
  const [state, setState] = useState<State<T>>({ data: undefined, loading: true, error: undefined })

  useEffect(() => {
    let cancelled = false
    fn().then(
      (data) => {
        if (!cancelled) setState({ data, loading: false, error: undefined })
      },
      (error: Error) => {
        if (!cancelled) setState((s) => ({ data: s.data, loading: false, error }))
      },
    )
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version, nonce])

  const reload = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: undefined }))
    setNonce((n) => n + 1)
  }, [])

  return { ...state, reload }
}

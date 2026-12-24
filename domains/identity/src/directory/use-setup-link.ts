import { useRefresh } from '@aster/platform'
import { useEffect, useEffectEvent, useState } from 'react'
import type {
  DirectoryApi,
  DirectoryRefusal,
  SetupLink,
} from '../data/directory'

type LinkState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly link: SetupLink }
  | { readonly kind: 'failed'; readonly reason: DirectoryRefusal }

// Makes a link for a member, as soon as there is one. The secret lives only here and
// goes with the dialog.
export function useSetupLink(api: DirectoryApi, memberId: string | undefined) {
  const refresh = useRefresh()
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<LinkState>({ kind: 'loading' })
  const settle = useEffectEvent((result: SetupLink | DirectoryRefusal) => {
    if (typeof result !== 'string') {
      setState({ kind: 'ready', link: result })
      return
    }
    setState({ kind: 'failed', reason: result })
    // The list may show the member as they were.
    void refresh()
  })
  useEffect(() => {
    if (memberId === undefined) return
    let active = true
    void api.issuePasswordSetup(memberId).then((result) => {
      if (active) settle(result)
    })
    return () => {
      active = false
    }
  }, [api, memberId, attempt])
  return {
    state,
    retry: () => {
      setState({ kind: 'loading' })
      setAttempt((count) => count + 1)
    },
  }
}

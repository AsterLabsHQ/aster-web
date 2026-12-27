import {
  useKeptPages,
  useOnScreen,
  usePages,
  useQueue,
  useRefreshOf,
} from '@aster/platform'
import { useState } from 'react'
import type {
  Batch,
  Invitation,
  InvitationPage,
  InvitationRefusal,
  InvitationsApi,
} from './api'
import { changedInvitation, type AddressProblem } from './model'

type Page = InvitationPage & { readonly denied?: true }
const directory = {
  kind: 'preview',
  name: ['organization', 'invitations'],
} as const

export function useInvitations(api: InvitationsApi) {
  const pages = usePages<Page>({
    ...directory,
    staleTime: 0,
    read: async (cursor, signal) =>
      (await api.list(cursor, signal)) ?? { items: [], denied: true },
  })
  const loaded = pages.answer.state === 'ready' ? pages.answer.value : []
  return {
    ...pages,
    denied: loaded.some((page) => page.denied),
    items: loaded.flatMap((page) => page.items),
  }
}

export type Problem =
  | AddressProblem
  | { readonly reason: InvitationRefusal; readonly address?: string }

export function useInvite(api: InvitationsApi, onSent: () => void) {
  const [failure, reject] = useState<Problem>()
  const [pending, setPending] = useState(false)
  const here = useOnScreen()
  const enqueue = useQueue()
  const pages = useKeptPages()
  const kept = pages<Page>(directory)
  const refresh = useRefreshOf()

  function send(input: Batch) {
    if (pending) return
    setPending(true)
    reject(undefined)
    void enqueue(async () => {
      if (!here()) return
      const result = await api.create(input)
      if (!here()) return
      setPending(false)
      if (typeof result === 'string') reject({ reason: result })
      else if ('index' in result) {
        const address = input.targets.at(result.index)
        reject({
          reason: result.reason,
          ...(address !== undefined && { address }),
        })
      } else {
        const added = new Set(result.items.map((item) => item.id))
        kept.change((page, index) => {
          if (page.denied) return page
          const rest = page.items.filter(({ id }) => !added.has(id))
          return {
            ...page,
            items: index === 0 ? [...result.items, ...rest] : rest,
          }
        })
        onSent()
      }
      void refresh(directory)
    })
  }
  return { failure, reject, pending, send }
}

export type Action = {
  readonly invitation: Invitation
  readonly run: (
    api: InvitationsApi,
    id: string,
  ) => Promise<Invitation | InvitationRefusal | undefined>
}

export function useInvitationAction(
  api: InvitationsApi,
  pages: ReturnType<typeof useInvitations>,
  { invitation, run }: Action,
  onDone: () => void,
) {
  const [failure, reject] = useState<InvitationRefusal>()
  const [pending, setPending] = useState(false)
  const here = useOnScreen()
  const enqueue = useQueue()
  const current = pages.items.find(({ id }) => id === invitation.id)
  const changed = changedInvitation(invitation, current)
  const blocked =
    changed || pages.stale || failure === 'gone' || failure === 'closed'

  function confirm() {
    if (pending || blocked) return
    setPending(true)
    reject(undefined)
    void enqueue(async () => {
      if (!here()) return
      const result = await run(api, invitation.id)
      if (!here()) return
      if (typeof result === 'object')
        pages.change((page) => ({
          ...page,
          items: page.items.map((row) => (row.id === result.id ? result : row)),
        }))
      // Withdrawal has no response body. Wait for the current status and focus target.
      await pages.refresh()
      if (!here()) return
      if (typeof result === 'string') reject(result)
      else onDone()
      setPending(false)
    })
  }
  return { confirm, blocked, pending, failure, current, changed }
}

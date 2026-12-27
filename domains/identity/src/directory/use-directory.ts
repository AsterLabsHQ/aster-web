import { useMessages } from '@aster/i18n/identity-settings'
import {
  useAnswer,
  useKept,
  useOnScreen,
  useQueue,
  useRefresh,
} from '@aster/platform'
import { useToast } from '@aster/ui'
import { useState } from 'react'
import {
  directoryReading,
  type DirectoryApi,
  type DirectoryMember,
  type DirectoryRefusal,
  type TenantRole,
} from '../data/directory'
import { refusalText } from './texts'

export type DirectoryNote = {
  // The chosen role shows at once while the request runs.
  readonly role?: TenantRole
  readonly pending?: string
  readonly error?: string
}

export function useDirectory(api: DirectoryApi) {
  const t = useMessages()
  const reading = directoryReading(api)
  const kept = useKept(reading)
  const refresh = useRefresh()
  const isOnScreen = useOnScreen()
  const { show } = useToast()
  // One change after the other so an older response never hides a newer one.
  const enqueue = useQueue()
  const [notes, setNotes] = useState<ReadonlyMap<string, DirectoryNote>>(
    new Map(),
  )
  const [deactivated, setDeactivated] = useState<string>()
  const answer = useAnswer({
    ...reading,
    select: (members) => members,
  })

  function note(id: string, next: DirectoryNote) {
    setNotes((all) => new Map(all).set(id, next))
  }

  // Sends one change of a member and shows how it goes in the row.
  function change(
    { id, name }: DirectoryMember,
    going: DirectoryNote,
    send: () => Promise<DirectoryMember | DirectoryRefusal>,
    onSaved?: (current: DirectoryMember) => void,
  ) {
    note(id, { ...going, pending: t('memberSaving') })
    void enqueue(async () => {
      const result = await send()
      if (typeof result !== 'string') {
        kept.change(
          (all) =>
            all?.map((member) => (member.id === id ? result : member)) ?? null,
        )
        if (isOnScreen()) onSaved?.(result)
        await refresh()
        note(id, {})
        return
      }
      const reason = refusalText(t, result)
      note(id, { error: reason })
      if (!isOnScreen())
        show({
          tone: 'destructive',
          title: t('directoryNotChanged', { name }),
          detail: reason,
        })
      if (result === 'forbidden' || result === 'ownerOnly' || result === 'gone')
        await refresh()
    })
  }

  return {
    answer,
    offer: {
      id: deactivated,
      dismiss: () => {
        setDeactivated(undefined)
      },
    },
    noteOf: (id: string) => notes.get(id) ?? {},
    changeRole: (member: DirectoryMember, role: TenantRole) => {
      change(member, { role }, () => api.setRole(member.id, role))
    },
    setActive: (member: DirectoryMember, active: boolean) => {
      change(
        member,
        {},
        () => api.setActive(member.id, active),
        (current) => {
          if (current.kind !== 'human') return
          if (!current.active) setDeactivated(current.id)
          else setDeactivated((id) => (id === current.id ? undefined : id))
        },
      )
    },
  }
}

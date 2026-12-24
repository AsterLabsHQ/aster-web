import { useMessages } from '@aster/i18n'
import { useAnswer, useKept, useQueue, useRefresh } from '@aster/platform'
import { useState } from 'react'
import {
  directoryReading,
  type DirectoryApi,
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
  // One change after the other so an older response never hides a newer one.
  const enqueue = useQueue()
  const [notes, setNotes] = useState<ReadonlyMap<string, DirectoryNote>>(
    new Map(),
  )
  const answer = useAnswer({
    ...reading,
    select: (members) => members,
  })

  function note(id: string, next: DirectoryNote) {
    setNotes((all) => new Map(all).set(id, next))
  }

  async function refuse(id: string, refusal: DirectoryRefusal) {
    note(id, { error: refusalText(t, refusal) })
    if (
      refusal === 'forbidden' ||
      refusal === 'ownerOnly' ||
      refusal === 'gone'
    )
      await refresh()
  }

  return {
    answer,
    noteOf: (id: string) => notes.get(id) ?? {},
    changeRole: (id: string, role: TenantRole) => {
      note(id, { role, pending: t('memberSaving') })
      void enqueue(async () => {
        const result = await api.setRole(id, role)
        if (typeof result === 'string') {
          await refuse(id, result)
          return
        }
        kept.change((all) =>
          all === null
            ? null
            : all.map((member) => (member.id === id ? result : member)),
        )
        await refresh()
        note(id, {})
      })
    },
    setActive: (id: string, active: boolean) => {
      note(id, { pending: t('memberSaving') })
      void enqueue(async () => {
        const result = await api.setActive(id, active)
        if (typeof result === 'string') {
          await refuse(id, result)
          return
        }
        kept.change((all) =>
          all === null
            ? null
            : all.map((member) => (member.id === id ? result : member)),
        )
        await refresh()
        note(id, {})
      })
    },
  }
}

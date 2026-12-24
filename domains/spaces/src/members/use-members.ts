import { useMessages } from '@aster/i18n'
import { useAnswer, useKept, useRefresh } from '@aster/platform'
import { useState } from 'react'
import { membersReading, type Group, type MemberRefusal } from '../data/members'
import { refusalText, type Role } from './texts'

export type Note<Some> = {
  // The new role shows at once.
  readonly role?: Some
  readonly pending?: string
  readonly error?: string
}

// The members with what happens to each of them right now.
export function useMembers<Some extends Role>(group: Group<Some>) {
  const t = useMessages()
  const reading = membersReading(group)
  const kept = useKept(reading)
  const refresh = useRefresh()
  const [notes, setNotes] = useState<ReadonlyMap<string, Note<Some>>>(new Map())
  const answer = useAnswer({
    ...reading,
    select: (members) => members,
  })
  function note(id: string, next: Note<Some>) {
    setNotes((all) => new Map(all).set(id, next))
  }
  async function refuse(id: string, refusal: MemberRefusal) {
    note(id, { error: refusalText(t, refusal) })
    // The page knows too much: something changed since it was read.
    if (refusal === 'forbidden' || refusal === 'gone') await refresh()
  }
  return {
    answer,
    noteOf: (id: string) => notes.get(id) ?? {},
    change: async (id: string, role: Some) => {
      note(id, { role, pending: t('memberSaving') })
      const result = await group.api.set(group.id, id, role)
      if (typeof result === 'string') {
        await refuse(id, result)
        return
      }
      kept.change((members) =>
        members.map((member) => (member.id === id ? result : member)),
      )
      note(id, {})
      // Rights decide what every other answer holds.
      await refresh()
    },
    remove: async (id: string, onGone?: () => void) => {
      note(id, { pending: t('memberRemoving') })
      const refusal = await group.api.remove(group.id, id)
      if (refusal) {
        await refuse(id, refusal)
        return
      }
      onGone?.()
      kept.change((members) => members.filter((member) => member.id !== id))
      await refresh()
      // Only the direct membership is gone. A department can hold another one.
      const stays = kept.get()?.some((member) => member.id === id) === true
      note(id, stays ? { error: t('memberStays') } : {})
    },
  }
}

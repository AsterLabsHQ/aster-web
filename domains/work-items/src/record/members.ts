import type { PersonChoice } from '@aster/view-query'
import type { WorkItemPeople } from '../types'
import type { RecordMember } from './api'

export function toMention({ id, name }: RecordMember) {
  return { id, name, kind: 'member' as const }
}

function same(first: string, second: string) {
  return first.toLocaleLowerCase() === second.toLocaleLowerCase()
}

export function peopleOf(
  members: readonly RecordMember[],
  me: string,
): WorkItemPeople {
  const people = members.map(({ id, name }): PersonChoice => ({
    kind: 'person',
    id,
    label: name,
  }))
  return {
    me,
    find: (id) => people.find((person) => person.id === id),
    search: (query) => {
      const part = query.trim().toLocaleLowerCase()
      return Promise.resolve(
        people.filter(({ label }) => label.toLocaleLowerCase().includes(part)),
      )
    },
    resolve: (names) =>
      Promise.resolve(
        new Map(
          names.flatMap((name) => {
            const [person, other] = people.filter(({ label }) =>
              same(label, name),
            )
            return person && !other ? [[name, person] as const] : []
          }),
        ),
      ),
  }
}

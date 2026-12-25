import type { GridPerson } from '@aster/grid'
import { useMessages } from '@aster/i18n/work-items'
import type { PersonChoice } from '@aster/view-query'
import type { WorkItem, WorkItemPeople, WorkItemSchema } from './types'
import { idsOf } from './values'

export function toPerson({ id, label, src, agent }: PersonChoice): GridPerson {
  return { memberId: id, name: label, src, agent }
}

// Somebody that the caller does not know is still somebody, and not “unassigned”.
export function usePersonOf({ find }: WorkItemPeople) {
  const t = useMessages()
  return (id: string | undefined): PersonChoice | undefined =>
    id === undefined
      ? undefined
      : (find(id) ?? { kind: 'person', id, label: t('panelUnknownValue') })
}

// The names of several people, as a screen reader and a tooltip give them.
export function useNames() {
  const t = useMessages()
  return (people: readonly Pick<GridPerson, 'name'>[]) =>
    people
      .map(({ name }) => name)
      .reduce((first, second) => t('viewValues', { first, second }))
}

export function useOwnerOf({ roles, people }: WorkItemSchema) {
  const personOf = usePersonOf(people)
  return (item: Pick<WorkItem, 'values'>) =>
    personOf(idsOf(item, roles.owner)[0])
}

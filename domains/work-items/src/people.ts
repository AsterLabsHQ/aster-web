import type { GridPerson } from '@aster/grid'
import { useMessages } from '@aster/i18n'
import type { PersonChoice } from '@aster/view-query'
import type { WorkItemPeople } from './types'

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

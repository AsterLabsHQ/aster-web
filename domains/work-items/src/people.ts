import type { GridPerson } from '@aster/grid'
import type { PersonChoice } from '@aster/view-query'

export function toPerson({ id, label, src, agent }: PersonChoice): GridPerson {
  return { memberId: id, name: label, src, agent }
}

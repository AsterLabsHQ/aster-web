import { useMessages } from '@aster/i18n/project-settings'
import { useStatusName } from '../workflows/statuses'
import { isMove, type Step } from './steps'

// How people tell the steps of several workflows apart.
export function useStepName() {
  const t = useMessages()
  const nameOf = useStatusName()
  return ({ workflow: { name, statuses }, at }: Step) => {
    if (!isMove(at)) return t('stepNode', { workflow: name, name: at.name })
    function statusName(id: string) {
      const index = statuses.findIndex((status) => status.id === id)
      const status = statuses.at(index)
      return status ? nameOf(status, index + 1) : id
    }
    return t('stepMove', {
      workflow: name,
      from: statusName(at.from),
      to: statusName(at.to),
    })
  }
}

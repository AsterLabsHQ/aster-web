import { useMessages } from '@aster/i18n/project-settings'
import { statusNameIn } from '../workflows/kinds'
import { isMove, type Step } from './steps'

// How people tell the steps of several workflows apart.
export function useStepName() {
  const t = useMessages()
  return ({ workflow: { name, statuses }, at }: Step) =>
    isMove(at)
      ? t('stepMove', {
          workflow: name,
          from: statusNameIn(t, statuses, at.from),
          to: statusNameIn(t, statuses, at.to),
        })
      : t('stepNode', { workflow: name, name: at.name })
}

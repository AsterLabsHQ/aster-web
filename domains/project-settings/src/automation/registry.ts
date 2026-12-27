import type { Text } from './entry'
import type { AutomationDefinition, Rule } from './port'
import { stepLine } from './steps'
import { triggerLine } from './triggers'

export { stepEntries, stepEntry, stepLabel, stepLine } from './steps'
export { triggerEntries, triggerEntry } from './triggers'

export function ruleLine(
  t: Text,
  definition: AutomationDefinition,
  { trigger, actions }: Pick<Rule, 'trigger' | 'actions'>,
) {
  const when = triggerLine(t, definition, trigger)
  const [first, ...more] = actions.map((step) => stepLine(t, definition, step))
  if (first === undefined || first === '') return when
  const steps = more.reduce(
    (before, next) => t('lineThen', { before, next }),
    first,
  )
  return t('lineRule', { when, steps })
}

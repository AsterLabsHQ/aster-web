import type { TriggerProps } from '../entry'
import { WhenType } from './parts'

export function AssigneesChanged(control: TriggerProps) {
  return <WhenType control={control} />
}

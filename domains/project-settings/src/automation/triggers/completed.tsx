import type { TriggerProps } from '../entry'
import { WhenNode } from './parts'

export function Completed(control: TriggerProps) {
  return <WhenNode control={control} />
}

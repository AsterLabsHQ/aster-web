import type { TriggerProps } from '../entry'
import { WhenNode } from './parts'

export function Activated(control: TriggerProps) {
  return <WhenNode control={control} />
}

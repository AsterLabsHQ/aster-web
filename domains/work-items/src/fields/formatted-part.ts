import { createPart } from '../part'
import type { FieldControlProps } from './kind'

// Only a form needs the editor. A list knows every kind of field, but not this.
export const formattedText = createPart<FieldControlProps>(
  () => import('../views/formatted-text'),
)

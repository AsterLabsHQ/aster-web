import { createPart } from '../part'
import type { FieldControlProps } from './kind'

// Only a form needs it. A list just counts the files.
export const filesControl = createPart<FieldControlProps>(
  () => import('../views/files-control'),
)

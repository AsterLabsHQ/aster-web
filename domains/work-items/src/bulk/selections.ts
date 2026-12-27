import { defer } from '@aster/platform'
import { createPart } from '../part'
import { selectionCommands } from './registry'

// The list and the recycle bins offer the same actions. Each loads its dialog later.
const fields = () => import('./edit')
const workflow = () => import('./workflow-dialog')
export const selections = selectionCommands({
  fields: createPart(fields),
  assign: defer(async () => (await fields()).AssignToMe),
  workflow: createPart(workflow),
  finish: defer(async () => (await workflow()).MarkDone),
  lifecycle: createPart(() => import('./lifecycle')),
})

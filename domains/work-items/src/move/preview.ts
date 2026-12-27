import type { CommandProject } from '../record/commands'
import { confirmation, remap } from '../transfer/preview'
import { issueText } from '../transfer/texts'
import type {
  DroppedOption,
  MoveInput,
  MovePreview,
  OptionMapping,
} from './api'

export function commitMove(
  input: MoveInput,
  revision: string,
  preview: MovePreview,
) {
  return confirmation({ ...input, revision }, preview, preview.canMove)
}

export function mapField(
  input: MoveInput,
  source: string,
  target: string,
): MoveInput {
  const { fieldMapping, optionMapping, ...rest } = input
  const fields = remap(fieldMapping ?? [], source, target)
  // An option belongs to its target field. A new destination needs new choices.
  const options = optionMapping?.filter(
    ({ sourceFieldId }) => sourceFieldId !== source,
  )
  return {
    ...rest,
    ...(fields.length && { fieldMapping: fields }),
    ...(options !== undefined &&
      options.length > 0 && { optionMapping: options }),
  }
}

type Option = Pick<DroppedOption, 'sourceFieldId' | 'sourceOptionId'>
function sameOption(first: Option, second: Option) {
  return (
    first.sourceFieldId === second.sourceFieldId &&
    first.sourceOptionId === second.sourceOptionId
  )
}

export function mapOption(
  input: MoveInput,
  { sourceFieldId, sourceOptionId }: Option,
  targetOptionId: string,
): MoveInput {
  const { optionMapping, ...rest } = input
  const source = { sourceFieldId, sourceOptionId }
  const options =
    optionMapping?.filter((item) => !sameOption(item, source)) ?? []
  if (targetOptionId) options.push({ ...source, targetOptionId })
  return { ...rest, ...(options.length && { optionMapping: options }) }
}

// Once a replacement succeeds it leaves droppedOptions. Keep it editable.
export function optionChoices(
  preview: MovePreview,
  mappings: readonly OptionMapping[],
) {
  const options = [...preview.droppedOptions]
  for (const mapping of mappings) {
    if (options.some((one) => sameOption(one, mapping))) continue
    const targetFieldId = preview.mappedFields.find(
      (field) => field.sourceFieldId === mapping.sourceFieldId,
    )?.targetFieldId
    if (targetFieldId !== undefined && targetFieldId !== null)
      options.push({ ...mapping, targetFieldId })
  }
  return options.map((option) => ({
    option,
    value:
      mappings.find((mapping) => sameOption(mapping, option))?.targetOptionId ??
      '',
  }))
}

export function moveSummary(preview: MovePreview) {
  const fields = [...preview.mappedFields]
  for (const sourceFieldId of preview.droppedFieldIds)
    if (!fields.some((field) => field.sourceFieldId === sourceFieldId))
      fields.push({ sourceFieldId, targetFieldId: null })
  const reasons = new Set(
    preview.blockers.map(({ code }) => issueText(code, 'moveBlocked')),
  )
  if (preview.missingFieldIds.length) reasons.add('moveMissing')
  if (!preview.canMove && !reasons.size) reasons.add('moveBlocked')
  return { fields, reasons: [...reasons] }
}

export function destinationsFor(
  projects: CommandProject['projects'],
  spaces: CommandProject['spaces'],
  source: string,
) {
  if (projects.state !== 'ready') return projects
  if (spaces.state !== 'ready') return spaces
  const names = new Map(spaces.value.map(({ id, name }) => [id, name]))
  // A project can be visible even when its space is not.
  const groups = new Map<string, (typeof projects.value)[number][]>()
  for (const project of projects.value) {
    if (project.id === source) continue
    const group = groups.get(project.spaceId) ?? []
    group.push(project)
    groups.set(project.spaceId, group)
  }
  return {
    state: 'ready' as const,
    value: [...groups.values()]
      .flat()
      .map((project) => ({ ...project, space: names.get(project.spaceId) })),
  }
}

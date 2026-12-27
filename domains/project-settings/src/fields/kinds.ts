import type { Message } from '@aster/i18n/project-settings'
import type { IconName } from '@aster/ui/icons'
import type { Field, FieldKindName } from '../api'

type FieldKind = {
  readonly icon: IconName
  readonly name: Message
  // A person chooses from a list that stands in the field.
  readonly options?: true
  // The server computes it, so nobody fills it in.
  readonly computed?: true
}

// Everything these pages know about the kinds of fields. A kind without a line does not compile.
const fieldKinds: Readonly<Record<FieldKindName, FieldKind>> = {
  text: { icon: 'FileText', name: 'kindText' },
  rich_text: { icon: 'FileText', name: 'kindRichText' },
  number: { icon: 'Hash', name: 'kindNumber' },
  percentage: { icon: 'Hash', name: 'kindPercentage' },
  select: { icon: 'List', name: 'kindSelect', options: true },
  multi_select: { icon: 'Bookmark', name: 'kindMultiSelect', options: true },
  tags: { icon: 'Bookmark', name: 'kindTags' },
  boolean: { icon: 'SquareCheck', name: 'kindBoolean' },
  date: { icon: 'Calendar', name: 'kindDate' },
  date_range: { icon: 'Calendar', name: 'kindDateRange' },
  url: { icon: 'Link', name: 'kindUrl' },
  member: { icon: 'User', name: 'kindMember' },
  multi_member: { icon: 'User', name: 'kindMultiMember' },
  attachment: { icon: 'Paperclip', name: 'kindAttachment' },
  compound: { icon: 'Rows3', name: 'kindCompound' },
  formula: { icon: 'Hash', name: 'kindFormula', computed: true },
}
export const kindOf = (kind: FieldKindName) => fieldKinds[kind]
export const isComputed = ({ kind }: Field) => kindOf(kind).computed === true
export const hasNumberFormat = (
  kind: FieldKindName,
  formula?: Field['formula'],
) =>
  kind === 'number' || (kind === 'formula' && formula?.resultKind === 'number')

// The kinds that a person can make here, in the order of the list. The others have parts
// that need an editor of their own, and stay as they are.
export const newKinds = [
  'text',
  'rich_text',
  'number',
  'percentage',
  'select',
  'multi_select',
  'tags',
  'boolean',
  'date',
  'date_range',
  'url',
  'member',
  'multi_member',
  'attachment',
] as const satisfies readonly FieldKindName[]

import type { GridCellCommit, GridColumn, GridOptionChoice } from '@aster/grid'
import type { useMessages } from '@aster/i18n/work-items'
import type { IconName } from '@aster/ui/icons'
import type { PersonChoice, ViewField } from '@aster/view-query'
import type { ReactNode } from 'react'
import type { useDateTexts } from '../dates'
import type { usePersonOf } from '../people'
import type {
  WorkItem,
  WorkItemDetail,
  WorkItemField,
  WorkItemPeople,
  WorkItemsSource,
  WorkItemValue,
} from '../types'

export type Translate = ReturnType<typeof useMessages>
export type EditorPage = Pick<WorkItemsSource, 'today' | 'calendar' | 'locale'>

// What a kind can ask for. A kind that needs more adds it here.
type FieldContext = {
  readonly t: Translate
  readonly people: WorkItemPeople
}
// What it takes to put a value into words.
export type FieldReading = FieldContext & {
  readonly dates: ReturnType<typeof useDateTexts>
  readonly personOf: ReturnType<typeof usePersonOf>
  // Names an option that the field no longer has. Without it, nobody sees that option.
  readonly gone?: string
}

// What a value shows. Each screen draws it in its own way.
export type FieldDisplay =
  | { readonly kind: 'text' | 'number' | 'date'; readonly text: string }
  | { readonly kind: 'link'; readonly href: string }
  | { readonly kind: 'options'; readonly options: readonly GridOptionChoice[] }
  // Free words, which have no color of their own.
  | { readonly kind: 'words'; readonly words: readonly string[] }
  | {
      readonly kind: 'people'
      readonly people: readonly [PersonChoice, ...PersonChoice[]]
      readonly multiple: boolean
    }
  | {
      readonly kind: 'flag'
      readonly on: boolean
      readonly choice: GridOptionChoice
    }

// Changes one value in its place. Closing it saves.
export type FieldEditorProps = {
  readonly field: WorkItemField
  readonly value: WorkItemValue | undefined
  readonly page: EditorPage
  readonly people: WorkItemPeople
  readonly onChange: (value: WorkItemValue | undefined) => void
  readonly onClose: () => void
}

// One field of a form. The form keeps the value.
export type FieldControlProps = {
  readonly field: WorkItemField
  readonly value: WorkItemValue | undefined
  // The name of the field, and whether a person can leave it out.
  readonly label: string
  readonly error: string | undefined
  readonly focusRequest: object | undefined
  readonly page: EditorPage
  readonly people: WorkItemPeople
  readonly mentions: WorkItemDetail['mentions']
  readonly onChange: (value: WorkItemValue | undefined) => void
}

// Everything that the app knows about one kind of field. A new kind is one more file
// with this shape, and one more line in `kindOf`.
export type FieldKind = {
  readonly icon: IconName
  // Where the drawer shows it: beside another field, in a row of its own, as several
  // lines, or in a section of its own as a longer text or as files.
  readonly place: 'short' | 'row' | 'lines' | 'section' | 'files'
  // A press on the value follows it, so another button opens the editor.
  readonly follows?: true
  // Somebody wrote it, so nobody replaces a newer one without knowing.
  readonly written?: true
  readonly display: (
    value: WorkItemValue | undefined,
    reading: FieldReading,
  ) => FieldDisplay | undefined
  // What is wrong with a value that somebody wrote.
  readonly problem: (
    value: WorkItemValue | undefined,
    field: WorkItemField,
    t: Translate,
  ) => string | undefined
  // The value as the server gets it.
  readonly tidy: (value: WorkItemValue | undefined) => WorkItemValue | undefined
  // How a view filters, sorts and groups by it. Empty: it cannot.
  readonly queries: (
    field: WorkItemField,
    context: FieldContext,
  ) => readonly Omit<ViewField, 'icon'>[]
  // Without it, the table does not show the field.
  readonly column?: {
    readonly width: number
    readonly align?: GridColumn<WorkItem>['align']
    // What the clipboard gets, when that is not what the cell shows.
    readonly copy?: (
      value: WorkItemValue | undefined,
      reading: FieldReading,
    ) => string
    // Without it, nobody changes the value in the table.
    readonly edit?: (
      field: WorkItemField,
      reading: FieldReading,
    ) => NonNullable<GridColumn<WorkItem>['edit']>
    // The value of a changed cell, when the cell does not hold it as it is.
    readonly value?: (cell: GridCellCommit) => WorkItemValue | undefined
  }
  readonly editor: (props: FieldEditorProps) => ReactNode
  readonly control: (props: FieldControlProps) => ReactNode
}

const same = (value: WorkItemValue | undefined) => value

export function missing(
  { name, required }: Pick<WorkItemField, 'name' | 'required'>,
  t: Translate,
) {
  return required === true ? t('itemsRequired', { field: name }) : undefined
}

// What most kinds have in common.
export const common = {
  problem: (value, field, t) => (value ? undefined : missing(field, t)),
  tidy: same,
} as const satisfies Partial<FieldKind>

export const everything = { filterable: true, sortable: true, groupable: true }
export const ungrouped = { ...everything, groupable: false }

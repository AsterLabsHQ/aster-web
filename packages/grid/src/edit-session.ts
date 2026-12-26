import type { WriteSnapshot } from './write'
import type {
  GridCellCommit,
  GridDatesConfig,
  GridPerson,
  GridSkippedCell,
} from './types'
import type { EditKeyInput } from './edit-keys'

export type IdleEditSession = {
  readonly status: 'idle'
}

type EditOrigin = 'keyboard' | 'pointer'

type SessionBase = {
  readonly status: 'editing'
  readonly rowIndex: number
  readonly columnIndex: number
  readonly rowId: string
  readonly groupId?: string | undefined
  readonly columnId: string
  readonly header: string
  readonly origin: EditOrigin
  readonly entry: 'replace-all' | 'typed'
  readonly error: string | undefined
  readonly underlyingChanged: boolean
  readonly focused: boolean
}

type ValueFields<K extends GridCellCommit['kind']> = {
  readonly kind: K
  readonly previous: Extract<GridCellCommit, { kind: K }>['previous']
  readonly draft: Extract<GridCellCommit, { kind: K }>['value']
}

export type TextFields = ValueFields<'text'> & {
  readonly composing: boolean
  readonly maxLength?: number | undefined
  readonly placeholder?: string | undefined
}

export type DateFields = ValueFields<'dateRange'> & {
  readonly startText: string
  readonly endText: string
}

export type PickerFields = { readonly query: string } & (
  | ValueFields<'options-single'>
  | ValueFields<'options-multiple'>
  | ValueFields<'person-single'>
  | ValueFields<'person-multiple'>
)

export type ActiveTextEditSession = SessionBase & TextFields

export type PickerEditSession = SessionBase & PickerFields

export type DateEditSession = SessionBase & DateFields

export type ActiveSession =
  ActiveTextEditSession | PickerEditSession | DateEditSession

export type EditSession = IdleEditSession | ActiveSession

export const idleEditSession: IdleEditSession = { status: 'idle' }

export type GridEditSnapshot<Row> = WriteSnapshot<Row> & {
  readonly dates?: GridDatesConfig | undefined
  readonly rowCount: number
  readonly columnCount: number
  readonly loadedRowIndices: Iterable<number>
}

export type EditStartEvent =
  | {
      readonly type: 'enter-key'
      readonly rowIndex: number
      readonly columnIndex: number
    }
  | {
      readonly type: 'f2-key'
      readonly rowIndex: number
      readonly columnIndex: number
    }
  | {
      readonly type: 'click-active-cell'
      readonly rowIndex: number
      readonly columnIndex: number
      readonly wasActive: boolean
      readonly isLinkText?: boolean | undefined
    }
  | {
      readonly type: 'click-affordance'
      readonly rowIndex: number
      readonly columnIndex: number
    }
  | {
      readonly type: 'printable-key'
      readonly rowIndex: number
      readonly columnIndex: number
      readonly input: EditKeyInput
    }

export type EditEvent =
  | EditStartEvent
  | {
      readonly type: 'date-input'
      readonly startText: string
      readonly endText: string
      readonly commit: boolean
    }
  | { readonly type: 'query'; readonly query: string }
  | { readonly type: 'clear' }
  | { readonly type: 'pick-option'; readonly id: string }
  | { readonly type: 'pick-person'; readonly person: GridPerson }
  | {
      readonly type: 'change'
      readonly value: string
      readonly composing?: boolean
    }
  | {
      readonly type: 'enter'
      readonly input: EditKeyInput
      readonly composing: boolean
    }
  | {
      readonly type: 'escape'
      readonly input?: EditKeyInput | undefined
      readonly composing?: boolean | undefined
    }
  | {
      readonly type: 'tab'
      readonly shiftKey: boolean
    }
  | {
      readonly type: 'pointer-down-cell'
      readonly rowIndex: number
      readonly columnIndex: number
    }
  | {
      readonly type: 'pointer-down-outside'
    }
  | {
      readonly type: 'reenter-grid'
    }
  | {
      readonly type: 'focus-editor'
    }
  | {
      readonly type: 'result-change'
    }
  | {
      readonly type: 'sync'
    }

export type EditEffect =
  | {
      readonly kind: 'reveal'
      readonly rowIndex: number
      readonly columnIndex: number
    }
  | {
      readonly kind: 'focus-editor'
      readonly selectAll: boolean
    }
  | {
      readonly kind: 'focus-table'
      readonly origin: EditOrigin
    }
  | {
      readonly kind: 'move-active'
      readonly rowIndex: number
      readonly columnIndex: number
    }
  | {
      readonly kind: 'commit'
      readonly commit: GridCellCommit
    }
  | {
      readonly kind: 'skip'
      readonly skipped: GridSkippedCell
    }
  | {
      readonly kind: 'announce-discarded'
      readonly header: string
    }

export type EditTransition = {
  readonly state: EditSession
  readonly effects: readonly EditEffect[]
}

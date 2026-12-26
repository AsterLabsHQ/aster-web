import type { OptionHue, WorkItemType } from '@aster/tokens'
import type { IconName } from '@aster/ui/icons'
import type { ReactNode, Ref } from 'react'
import type { CellContent, GridPerson } from './cell-value'

export type BoardColumnData = {
  readonly id: string
  readonly title: string
  readonly mark?:
    | { readonly kind: 'option'; readonly hue: OptionHue }
    | { readonly kind: 'icon'; readonly icon: IconName }
    | ({ readonly kind: 'person' } & GridPerson)
    | { readonly kind: 'unassigned' }
    | undefined
  readonly count: number
  readonly limit?: number | undefined
  readonly collapsed: boolean
  readonly addable: boolean
}

export type BoardFact = {
  readonly field: string
  readonly icon: IconName
  readonly content:
    | Exclude<CellContent, { kind: 'link' } | { kind: 'empty' }>
    | { kind: 'number'; text: string }
}

export type BoardCardData = {
  readonly id: string
  readonly key: string
  readonly title: string
  readonly type: WorkItemType
  readonly priority?:
    { readonly label: string; readonly hue: OptionHue } | undefined
  readonly facts: readonly BoardFact[]
  readonly person?: GridPerson | null | undefined
  readonly note?:
    | { readonly text: string; readonly tone?: 'destructive' | 'warning' }
    | undefined
  readonly agentText?: string | undefined
}

export type BoardLabels = {
  readonly addItem?: string | undefined
  readonly showMore: (count: number) => string
  readonly loading: string
  readonly empty: string
  readonly count: (count: number, limit?: number) => string
  readonly overLimit: (count: number, limit: number) => string
  readonly unassigned: string
  readonly add: (title: string) => string
  readonly collapse: (title: string) => string
  readonly expand: (title: string) => string
}

export type Part = { ref: Ref<HTMLDivElement>; children: ReactNode }

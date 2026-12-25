import type { CellContent } from '@aster/grid'
import { useMessages } from '@aster/i18n/work-items'
import { toTag, type FieldDisplay } from '../fields'
import { toPerson, useNames } from '../people'

export type FieldCell = Exclude<CellContent, { kind: 'link' | 'empty' }>

// A value as a cell of the table and a card on the board show it.
export function useFieldCell() {
  const t = useMessages()
  const names = useNames()
  const more = {
    overflowText: (count: number) => t('gridMore', { count }),
    overflowLabel: (count: number) => t('gridMoreLabel', { count }),
  }
  return (display: FieldDisplay): FieldCell => {
    switch (display.kind) {
      case 'text':
      case 'number':
        return { kind: 'text', text: display.text }
      case 'date':
        return { kind: 'date', text: display.text }
      case 'link':
        return { kind: 'text', text: display.href }
      case 'flag':
        return { kind: 'text', text: display.choice.label }
      case 'options':
        return { kind: 'options', options: display.options, ...more }
      case 'words':
        return { kind: 'options', options: display.words.map(toTag), ...more }
      case 'people': {
        const [first] = display.people
        if (!display.multiple) return { kind: 'person', ...toPerson(first) }
        const people = display.people.map(toPerson)
        return { kind: 'people', people, label: names(people), ...more }
      }
    }
  }
}

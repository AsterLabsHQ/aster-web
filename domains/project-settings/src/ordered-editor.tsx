import { useMessages } from '@aster/i18n/project-settings'
import {
  Button,
  FormGroup,
  IconButton,
  ReorderList,
  SearchSelect,
  type Choice,
} from '@aster/ui'
import { useState, type ReactNode } from 'react'
import { useSelectLabels } from './choices'

type Entry = { readonly id: string }

// What the controls of one entry need.
export type EntryControls<Item extends Entry> = {
  readonly item: Item
  // How a person hears of it, also before it has a name.
  readonly name: string
  readonly focusRequest: object | undefined
  readonly onChange: (item: Item) => void
  // Enter goes on with a new entry below.
  readonly onEnter: () => void
}

type Add<Item> = {
  readonly label: string
  // So many entries of its kind can be there.
  readonly full: boolean
  readonly newItem: () => Item
}

const none: readonly never[] = []

// Entries of a form in an order that people set, such as the options of a field. It adds,
// removes and moves them, and keeps the focus where the person works.
export function OrderedEditor<Item extends Entry>({
  label,
  tall = false,
  adds = none,
  error,
  disabled,
  items,
  nameOf,
  isFixed,
  canFocusItem,
  onChange,
  renderItem,
  picker,
}: {
  readonly label: string
  // A named group with controls on several lines.
  readonly tall?: boolean
  // Enter adds one of the first kind.
  readonly adds?: readonly Add<Item>[]
  readonly error?: string | undefined
  readonly disabled: boolean
  readonly items: readonly Item[]
  readonly nameOf: (item: Item, number: number) => string
  // Nobody can remove it. Without this, the last entry stays.
  readonly isFixed?: (item: Item) => boolean
  // Whether `renderItem` has an enabled control that can take the focus.
  readonly canFocusItem?: (item: Item) => boolean
  readonly onChange: (items: readonly Item[]) => void
  readonly renderItem: (controls: EntryControls<Item>) => ReactNode
  readonly picker?: {
    readonly label: string
    readonly choices: readonly Choice[]
    readonly newItem: (id: string) => Item
    readonly error?: string | undefined
  }
}) {
  const t = useMessages()
  const labels = useSelectLabels()
  // Without an entry left, focus goes to the picker or the first add button.
  const [focus, setFocus] = useState<{ readonly id?: string }>()
  const empty = focus?.id === undefined ? focus : undefined
  const canPick = picker !== undefined && picker.choices.length > 0
  const indexOf = (id: string) => items.findIndex((item) => item.id === id)
  const stays = (item: Item) => (isFixed ? isFixed(item) : items.length === 1)
  function insert(index: number, item: Item) {
    onChange(items.toSpliced(index + 1, 0, item))
    setFocus({ id: item.id })
  }
  function addAfter(index: number, add: Add<Item> | undefined) {
    if (add && !add.full) insert(index, add.newItem())
  }
  function remove(id: string) {
    const index = indexOf(id)
    const next = items.at(index + 1) ?? items.at(index - 1)
    onChange(items.filter((item) => item.id !== id))
    setFocus(next && next.id !== id ? { id: next.id } : {})
  }
  return (
    <FormGroup label={label} error={error}>
      <ReorderList
        tall={tall}
        items={items.map((item, index) => ({
          id: item.id,
          item,
          name: nameOf(item, index + 1),
          disabled,
        }))}
        labels={{
          move: (name) => t('reorderMove', { name }),
          position: (name, position, total) =>
            t('reorderPosition', { name, position, total }),
          up: t('reorderUp'),
          down: t('reorderDown'),
        }}
        onReorder={(rows) => {
          onChange(rows.map(({ item }) => item))
        }}
        renderRow={({ id, item, name }) => {
          const request = focus?.id === id ? focus : undefined
          const focusRemove =
            request !== undefined && canFocusItem?.(item) === false
          const content = renderItem({
            item,
            name,
            focusRequest: focusRemove ? undefined : request,
            onChange: (next) => {
              onChange(items.map((one) => (one.id === id ? next : one)))
            },
            onEnter: () => {
              if (!disabled) addAfter(indexOf(id), adds.at(0))
            },
          })
          const action = (
            <IconButton
              icon="X"
              label={t('optionRemove', { name })}
              disabled={disabled || stays(item)}
              keepsFocus
              focusRequest={focusRemove ? request : undefined}
              onClick={() => {
                remove(id)
              }}
            />
          )
          return tall ? (
            <FormGroup label={name} action={action}>
              {content}
            </FormGroup>
          ) : (
            <>
              {content}
              {action}
            </>
          )
        }}
      />
      {adds.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {adds.map((add, index) => (
            <Button
              key={add.label}
              icon="Plus"
              size="sm"
              disabled={disabled || add.full}
              keepsFocus
              focusRequest={!canPick && index === 0 ? empty : undefined}
              onClick={() => {
                addAfter(items.length - 1, add)
              }}
            >
              {add.label}
            </Button>
          ))}
        </div>
      )}
      {picker && (
        <SearchSelect
          label={picker.label}
          labelHidden
          placeholder={picker.label}
          items={picker.choices}
          value={null}
          disabled={disabled || !canPick}
          error={picker.error}
          labels={labels}
          focusRequest={canPick ? empty : undefined}
          restoreFocus={canPick}
          onValueChange={(choice) => {
            if (choice) insert(items.length - 1, picker.newItem(choice.id))
          }}
        />
      )}
    </FormGroup>
  )
}

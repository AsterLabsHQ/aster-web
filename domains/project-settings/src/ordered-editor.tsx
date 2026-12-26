import { useMessages } from '@aster/i18n/project-settings'
import { Button, FormGroup, IconButton, ReorderList } from '@aster/ui'
import { useState, type ReactNode } from 'react'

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
  adds = none,
  error,
  disabled,
  items,
  nameOf,
  isFixed,
  canFocusItem,
  onChange,
  onEmpty,
  renderItem,
  children,
}: {
  readonly label: string
  // Enter adds one of the first kind. Without any, people choose what to add from
  // `children` below the entries.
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
  // The last entry went, so the focus needs another place.
  readonly onEmpty?: () => void
  readonly renderItem: (controls: EntryControls<Item>) => ReactNode
  readonly children?: ReactNode
}) {
  const t = useMessages()
  const [focus, setFocus] = useState<Entry>()
  const indexOf = (id: string) => items.findIndex((item) => item.id === id)
  const stays = (item: Item) => (isFixed ? isFixed(item) : items.length === 1)
  function addAfter(index: number, add: Add<Item> | undefined) {
    if (!add || add.full) return
    const item = add.newItem()
    onChange(items.toSpliced(index + 1, 0, item))
    setFocus({ id: item.id })
  }
  function remove(id: string) {
    const index = indexOf(id)
    const next = items.at(index + 1) ?? items.at(index - 1)
    onChange(items.filter((item) => item.id !== id))
    if (next && next.id !== id) setFocus({ id: next.id })
    else onEmpty?.()
  }
  return (
    <FormGroup label={label} error={error}>
      <ReorderList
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
        renderRow={({ id, item, name }) => (
          <>
            {renderItem({
              item,
              name,
              focusRequest:
                focus?.id === id && canFocusItem?.(item) !== false
                  ? focus
                  : undefined,
              onChange: (next) => {
                onChange(items.map((one) => (one.id === id ? next : one)))
              },
              onEnter: () => {
                if (!disabled) addAfter(indexOf(id), adds.at(0))
              },
            })}
            <IconButton
              icon="X"
              label={t('optionRemove', { name })}
              disabled={disabled || stays(item)}
              keepsFocus
              focusRequest={
                focus?.id === id && canFocusItem?.(item) === false
                  ? focus
                  : undefined
              }
              onClick={() => {
                remove(id)
              }}
            />
          </>
        )}
      />
      {adds.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {adds.map((add) => (
            <Button
              key={add.label}
              icon="Plus"
              size="sm"
              disabled={disabled || add.full}
              keepsFocus
              onClick={() => {
                addAfter(items.length - 1, add)
              }}
            >
              {add.label}
            </Button>
          ))}
        </div>
      )}
      {children}
    </FormGroup>
  )
}

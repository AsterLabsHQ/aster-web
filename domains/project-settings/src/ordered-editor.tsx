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

// Entries of a form in an order that people set, such as the options of a field. It adds,
// removes and moves them, and keeps the focus where the person works.
export function OrderedEditor<Item extends Entry>({
  label,
  addLabel,
  error,
  disabled,
  items,
  most,
  nameOf,
  newItem,
  onChange,
  renderItem,
}: {
  readonly label: string
  readonly addLabel: string
  readonly error: string | undefined
  readonly disabled: boolean
  readonly items: readonly Item[]
  readonly most: number
  readonly nameOf: (item: Item, number: number) => string
  readonly newItem: () => Item
  readonly onChange: (items: readonly Item[]) => void
  readonly renderItem: (controls: EntryControls<Item>) => ReactNode
}) {
  const t = useMessages()
  const [focus, setFocus] = useState<Entry>()
  const full = items.length >= most
  const indexOf = (id: string) => items.findIndex((item) => item.id === id)
  function addAfter(index: number) {
    const item = newItem()
    onChange(items.toSpliced(index + 1, 0, item))
    setFocus({ id: item.id })
  }
  function remove(id: string) {
    const index = indexOf(id)
    const next = items.at(index + 1) ?? items.at(index - 1)
    onChange(items.filter((item) => item.id !== id))
    if (next && next.id !== id) setFocus({ id: next.id })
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
              focusRequest: focus?.id === id ? focus : undefined,
              onChange: (next) => {
                onChange(items.map((one) => (one.id === id ? next : one)))
              },
              onEnter: () => {
                if (!full && !disabled) addAfter(indexOf(id))
              },
            })}
            <IconButton
              icon="X"
              label={t('optionRemove', { name })}
              disabled={disabled || items.length === 1}
              keepsFocus
              onClick={() => {
                remove(id)
              }}
            />
          </>
        )}
      />
      <div className="flex">
        <Button
          icon="Plus"
          size="sm"
          disabled={disabled || full}
          keepsFocus
          onClick={() => {
            addAfter(items.length - 1)
          }}
        >
          {addLabel}
        </Button>
      </div>
    </FormGroup>
  )
}

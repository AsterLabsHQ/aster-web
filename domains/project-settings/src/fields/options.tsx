import { useMessages } from '@aster/i18n/project-settings'
import { Button, FormGroup, IconButton, Input, ReorderList } from '@aster/ui'
import { useState } from 'react'
import type { Option } from '../api'

const mostOptions = 100

// The choices of a field, in the order in which people see them. Items keep the id of an
// option, so a new name reaches all of them.
export function OptionsEditor({
  options,
  error,
  disabled,
  newId,
  onChange,
}: {
  readonly options: readonly Option[]
  readonly error: string | undefined
  readonly disabled: boolean
  readonly newId: () => string
  readonly onChange: (options: readonly Option[]) => void
}) {
  const t = useMessages()
  const [focus, setFocus] = useState<{ readonly id: string }>()
  const full = options.length >= mostOptions
  const nameOf = ({ id, label }: Option) =>
    label.trim() ||
    t('optionNumber', {
      number: options.findIndex((option) => option.id === id) + 1,
    })
  function addAfter(index: number) {
    const id = newId()
    onChange(options.toSpliced(index + 1, 0, { id, label: '' }))
    setFocus({ id })
  }
  function remove(id: string) {
    const index = options.findIndex((option) => option.id === id)
    const next = options.at(index + 1) ?? options.at(index - 1)
    onChange(options.filter((option) => option.id !== id))
    if (next && next.id !== id) setFocus({ id: next.id })
  }
  return (
    <FormGroup label={t('fieldOptions')} error={error}>
      <ReorderList
        items={options.map((option) => ({
          ...option,
          name: nameOf(option),
          disabled,
        }))}
        labels={{
          move: (name) => t('reorderMove', { name }),
          position: (name, position, total) =>
            t('reorderPosition', { name, position, total }),
          up: t('reorderUp'),
          down: t('reorderDown'),
        }}
        onReorder={(items) => {
          onChange(items.map(({ id, label }) => ({ id, label })))
        }}
        renderRow={({ id, label, name }) => (
          <>
            <div className="w-full min-w-0">
              <Input
                label={t('optionName', { name })}
                labelHidden
                size="md"
                value={label}
                onChange={(text) => {
                  onChange(
                    options.map((option) =>
                      option.id === id ? { id, label: text } : option,
                    ),
                  )
                }}
                onEnter={() => {
                  if (!full && !disabled)
                    addAfter(options.findIndex((option) => option.id === id))
                }}
                focusRequest={focus?.id === id ? focus : undefined}
              />
            </div>
            <IconButton
              icon="X"
              label={t('optionRemove', { name })}
              disabled={disabled || options.length === 1}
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
            addAfter(options.length - 1)
          }}
        >
          {t('optionAdd')}
        </Button>
      </div>
    </FormGroup>
  )
}

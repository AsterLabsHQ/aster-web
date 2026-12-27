import { useMessages } from '@aster/i18n/project-settings'
import { Input } from '@aster/ui'
import type { Option } from '../api'
import { ColorPicker } from '../color-picker'
import { withColor } from '../colors'
import { OrderedEditor } from '../ordered-editor'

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
  return (
    <OrderedEditor<Option>
      label={t('fieldOptions')}
      adds={[
        {
          label: t('optionAdd'),
          full: options.length >= mostOptions,
          newItem: () => ({ id: newId(), label: '' }),
        },
      ]}
      error={error}
      disabled={disabled}
      items={options}
      nameOf={({ label }, number) =>
        label.trim() || t('optionNumber', { number })
      }
      onChange={onChange}
      renderItem={({ item, name, focusRequest, onChange: change, onEnter }) => (
        <div className="flex w-full min-w-0 items-center gap-2">
          <div className="w-full min-w-0">
            <Input
              label={t('optionName', { name })}
              labelHidden
              size="md"
              value={item.label}
              onChange={(label) => {
                change({ ...item, label })
              }}
              onEnter={onEnter}
              focusRequest={focusRequest}
            />
          </div>
          <ColorPicker
            name={name}
            color={item.color}
            disabled={disabled}
            onChange={(color) => {
              change(withColor(item, color))
            }}
          />
        </div>
      )}
    />
  )
}

import { useMessages } from '@aster/i18n/project-settings'
import { Input, Select } from '@aster/ui'
import type { Status } from '../api'
import { ColorPicker } from '../color-picker'
import { withColor } from '../colors'
import { OrderedEditor, type EntryControls } from '../ordered-editor'
import { allStages, stageOf, stageText, statusNameAt } from './kinds'

const mostStatuses = 50

// The statuses of a workflow, in the order in which people see them. Items keep the id of a
// status, so a new name reaches all of them.
export function StatusesEditor({
  statuses,
  error,
  disabled,
  newId,
  onChange,
}: {
  readonly statuses: readonly Status[]
  readonly error: string | undefined
  readonly disabled: boolean
  readonly newId: () => string
  readonly onChange: (statuses: readonly Status[]) => void
}) {
  const t = useMessages()
  return (
    <OrderedEditor
      label={t('statuses')}
      adds={[
        {
          label: t('statusAdd'),
          full: statuses.length >= mostStatuses,
          newItem: () => ({ id: newId(), name: '', category: allStages[1] }),
        },
      ]}
      error={error}
      disabled={disabled}
      items={statuses}
      nameOf={(status, number) => statusNameAt(t, status, number)}
      onChange={onChange}
      renderItem={(controls) => (
        <StatusRow controls={controls} disabled={disabled} />
      )}
    />
  )
}

function StatusRow({
  controls: { item, name, focusRequest, onChange, onEnter },
  disabled,
}: {
  readonly controls: EntryControls<Status>
  readonly disabled: boolean
}) {
  const t = useMessages()
  return (
    <div className="flex w-full min-w-0 gap-2">
      <div className="w-full min-w-0">
        <Input
          label={t('optionName', { name })}
          labelHidden
          size="md"
          value={item.name}
          onChange={(next) => {
            onChange({ ...item, name: next })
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
          onChange(withColor(item, color))
        }}
      />
      <div className="w-full min-w-0">
        <Select
          label={t('stageFor', { name })}
          labelHidden
          size="md"
          disabled={disabled}
          options={allStages.map((stage) => ({
            value: stage,
            label: t(stageText(stage)),
          }))}
          value={item.category}
          onValueChange={(value) => {
            const category = stageOf(value)
            if (category) onChange({ ...item, category })
          }}
        />
      </div>
    </div>
  )
}

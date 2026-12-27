import { FormGroup } from '@aster/ui'
import type { Child } from '../api'
import { CurrentColors, FixedColors } from '../color-picker'
import { withColor } from '../colors'
import { FormatEditor } from './format-editor'
import { hasNumberFormat, kindOf } from './kinds'

// A compound field keeps its layout and children. Only their appearance changes.
export function ChildLooks({
  child,
  opened,
  current,
  disabled,
  tried,
  onChange,
}: {
  readonly child: Child
  readonly opened: Child | undefined
  readonly current: Child | undefined
  readonly disabled: boolean
  readonly tried: boolean
  readonly onChange: (child: Child) => void
}) {
  const numeric = hasNumberFormat(child.kind)
  if (!numeric && kindOf(child.kind).options !== true) return null
  const options = child.options ?? []
  return (
    <FormGroup label={child.name}>
      {numeric ? (
        <FormatEditor
          opened={opened?.numberFormat}
          current={current?.numberFormat}
          value={child.numberFormat}
          disabled={disabled}
          tried={tried}
          onChange={(numberFormat) => {
            onChange({ ...child, numberFormat })
          }}
        />
      ) : (
        <>
          <CurrentColors opened={opened?.options} current={current?.options} />
          <FixedColors
            items={options}
            disabled={disabled}
            onChange={(id, color) => {
              onChange({
                ...child,
                options: options.map((item) =>
                  item.id === id ? withColor(item, color) : item,
                ),
              })
            }}
          />
        </>
      )}
    </FormGroup>
  )
}

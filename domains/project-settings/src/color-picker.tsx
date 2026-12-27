import { useMessages } from '@aster/i18n/field-settings'
import { Description, Select } from '@aster/ui'
import { Fragment } from 'react'
import type { Option } from './api'
import { colorChoices, colorName, sameList, type Colored } from './colors'

export function ColorPicker({
  name,
  color,
  disabled,
  onChange,
}: {
  readonly name: string
  readonly color: Option['color']
  readonly disabled: boolean
  readonly onChange: (color: Option['color']) => void
}) {
  const t = useMessages()
  const { items, selected } = colorChoices(t)
  return (
    <div>
      <Select
        label={t('colorOf', { name })}
        labelHidden
        options={items}
        value={selected(color).value}
        disabled={disabled}
        onValueChange={(value) => {
          const choice = items.find((one) => one.value === value)
          if (choice) onChange(choice.hue)
        }}
      />
    </div>
  )
}

export function FixedColors({
  items,
  disabled,
  onChange,
}: {
  readonly items: readonly Colored[]
  readonly disabled: boolean
  readonly onChange: (id: string, color: Option['color']) => void
}) {
  return (
    <>
      {items.map((item) => (
        <Fragment key={item.id}>
          <div className="flex w-full min-w-0 items-center gap-2">
            <div className="w-full min-w-0">
              <Description>{colorName(item)}</Description>
            </div>
            <ColorPicker
              name={colorName(item)}
              color={item.color}
              disabled={disabled}
              onChange={(color) => {
                onChange(item.id, color)
              }}
            />
          </div>
        </Fragment>
      ))}
    </>
  )
}

export function CurrentColors({
  opened,
  current,
}: {
  readonly opened: readonly Colored[] | undefined
  readonly current: readonly Colored[] | undefined
}) {
  const t = useMessages()
  const { selected } = colorChoices(t)
  const unchanged = sameList(opened, current)
  function describe(item: Colored) {
    const old = opened?.find(({ id }) => id === item.id)
    if (
      unchanged &&
      old &&
      colorName(old) === colorName(item) &&
      old.color === item.color
    )
      return null
    return (
      <Description key={item.id}>
        {t('colorCurrent', {
          name: colorName(item),
          color: selected(item.color).label,
        })}
      </Description>
    )
  }
  return <>{current?.map(describe)}</>
}

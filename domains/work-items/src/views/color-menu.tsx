import { useMessages } from '@aster/i18n/work-items'
import { Menu, MenuGroup, MenuRadioGroup, MenuRadioItem } from '@aster/ui'
import type { WorkItemDisplay, WorkItemSchema } from '../types'
import { colorFields, statusColor } from '../view-display'

const noColor = ''

// What the color of an item stands for. `plain` also offers items without one.
export function ColorMenu({
  schema,
  color,
  plain = false,
  onChange,
}: Pick<WorkItemDisplay, 'color'> & {
  schema: WorkItemSchema
  plain?: boolean
  onChange: (color: WorkItemDisplay['color']) => void
}) {
  const t = useMessages()
  const label = t('chartColor')
  const choices = [
    { id: statusColor, name: t('gridStatus') },
    ...colorFields(schema),
  ]
  const known = choices.find(({ id }) => id === color)
  return (
    <Menu
      label={label}
      trigger={{
        label: known ? t('chartColorOf', { name: known.name }) : label,
        variant: 'ghost',
        size: 'sm',
        trailingIcon: 'ChevronDown',
      }}
    >
      <MenuGroup label={label}>
        <MenuRadioGroup label={label} value={known?.id ?? noColor}>
          {plain && (
            <MenuRadioItem
              value={noColor}
              onSelect={() => {
                onChange(undefined)
              }}
            >
              {t('chartNoColor')}
            </MenuRadioItem>
          )}
          {choices.map(({ id, name }) => (
            <MenuRadioItem
              key={id}
              value={id}
              onSelect={() => {
                onChange(id)
              }}
            >
              {name}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuGroup>
    </Menu>
  )
}

import { useMessages } from '@aster/i18n/work-items'
import {
  Menu,
  MenuGroup,
  MenuItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
} from '@aster/ui'

const noLanes = ''

// What a board by status adds to its columns: lanes, and how much fits into each column.
export function BoardMenu({
  fields,
  lane = noLanes,
  onLaneChange,
  onLimits,
}: {
  fields: readonly { readonly id: string; readonly name: string }[]
  lane: string | undefined
  onLaneChange: (lane: string | undefined) => void
  onLimits: () => void
}) {
  const t = useMessages()
  const label = t('boardSettings')
  return (
    <Menu
      label={label}
      trigger={{
        label,
        variant: 'ghost',
        size: 'sm',
        trailingIcon: 'ChevronDown',
      }}
    >
      {fields.length > 0 && (
        <>
          <MenuGroup label={t('boardLanes')}>
            <MenuRadioGroup label={t('boardLanes')} value={lane}>
              <MenuRadioItem
                value={noLanes}
                onSelect={() => {
                  onLaneChange(undefined)
                }}
              >
                {t('boardNoLanes')}
              </MenuRadioItem>
              {fields.map(({ id, name }) => (
                <MenuRadioItem
                  key={id}
                  value={id}
                  onSelect={() => {
                    onLaneChange(id)
                  }}
                >
                  {name}
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuGroup>
          <MenuSeparator />
        </>
      )}
      <MenuItem onSelect={onLimits}>{t('boardLimitsEdit')}</MenuItem>
    </Menu>
  )
}

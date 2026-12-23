import { useMessages, type Message } from '@aster/i18n'
import {
  Button,
  Menu,
  MenuCheckboxItem,
  MenuGroup,
  MenuItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  SearchField,
  SearchSelect,
  Spinner,
  ViewFilter,
  ViewFilters,
} from '@aster/ui'
import { usePickerLabels } from '../picker-labels'
import {
  mostPeople,
  type PeopleOrder,
  type SpaceMember,
  type WorkloadItem,
} from './api'
import { workId, type Lane } from './lanes'

export type PeopleFilter = {
  // Nobody chosen means everybody.
  readonly people: readonly string[]
  readonly search: string
  readonly onlyScheduled: boolean
  readonly order: PeopleOrder
}

const orders = [
  ['allocated_minutes_desc', 'peopleMostHours'],
  ['allocated_minutes_asc', 'peopleFewestHours'],
  ['scheduled_work_items_desc', 'peopleMostItems'],
  ['scheduled_work_items_asc', 'peopleFewestItems'],
] as const satisfies readonly (readonly [PeopleOrder, Message])[]

function WaitingMenu({
  lanes,
  complete,
  open,
  onOpenChange,
  onOpen,
}: {
  lanes: readonly Lane[]
  complete: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  onOpen: (item: WorkloadItem) => void
}) {
  const t = useMessages()
  const waiting = lanes.filter((lane) => lane.waiting.length > 0)
  const count = waiting.reduce((sum, lane) => sum + lane.waiting.length, 0)
  const label = t('peopleWaiting')
  if (complete && count === 0) return null
  return (
    <Menu
      label={label}
      trigger={{
        // Others can follow with the next people.
        label: complete ? t('peopleWaitingCount', { count }) : label,
        variant: 'ghost',
        size: 'sm',
        trailingIcon: 'ChevronDown',
      }}
      open={open}
      onOpenChange={onOpenChange}
    >
      {waiting.map((lane) => (
        <MenuGroup key={lane.id} label={lane.name}>
          {lane.waiting.map((item) => (
            <MenuItem
              key={workId(item)}
              onSelect={() => {
                onOpen(item)
              }}
            >
              {item.kind === 'node'
                ? t('timelineLinkSummary', {
                    value: item.recordTitle,
                    summary: item.name,
                  })
                : item.recordTitle}
            </MenuItem>
          ))}
        </MenuGroup>
      ))}
      {!complete && <MenuItem disabled>{t('itemsLoading')}</MenuItem>}
    </Menu>
  )
}

// Who and what the schedule shows.
export function PeopleToolbar({
  members,
  filter,
  onFilterChange,
  busy,
  onRetry,
  ...waiting
}: {
  members: readonly SpaceMember[]
  filter: PeopleFilter
  onFilterChange: (change: Partial<PeopleFilter>) => void
  // The answer to the present question is on its way.
  busy: boolean
  // The next people did not come.
  onRetry: (() => void) | undefined
} & Parameters<typeof WaitingMenu>[0]) {
  const t = useMessages()
  const { directory } = usePickerLabels()
  const people = members.map(({ id, name }) => ({
    kind: 'person' as const,
    id,
    label: name,
  }))
  const display = t('chartDisplay')
  return (
    <ViewFilters>
      <ViewFilter>
        <SearchSelect
          multiple
          size="sm"
          label={t('timelinePeopleColumn')}
          labelHidden
          placeholder={
            members.length > mostPeople
              ? t('peopleSome', { count: mostPeople, total: members.length })
              : t('peopleAll')
          }
          items={people}
          labels={directory}
          value={people.filter(({ id }) => filter.people.includes(id))}
          onValueChange={(next) => {
            if (next.length <= mostPeople)
              onFilterChange({ people: next.map(({ id }) => id) })
          }}
        />
      </ViewFilter>
      <SearchField
        label={t('viewSearch')}
        placeholder={t('viewSearch')}
        clearLabel={t('viewClearSearch')}
        value={filter.search}
        onValueChange={(search) => {
          onFilterChange({ search })
        }}
      />
      <Menu
        label={display}
        trigger={{
          label: display,
          variant: 'ghost',
          size: 'sm',
          trailingIcon: 'ChevronDown',
        }}
      >
        <MenuGroup label={t('peopleOrder')}>
          <MenuRadioGroup label={t('peopleOrder')} value={filter.order}>
            {orders.map(([order, name]) => (
              <MenuRadioItem
                key={order}
                value={order}
                onSelect={() => {
                  onFilterChange({ order })
                }}
              >
                {t(name)}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </MenuGroup>
        <MenuSeparator />
        <MenuCheckboxItem
          checked={filter.onlyScheduled}
          onCheckedChange={(onlyScheduled) => {
            onFilterChange({ onlyScheduled })
          }}
        >
          {t('peopleOnlyScheduled')}
        </MenuCheckboxItem>
      </Menu>
      <WaitingMenu
        lanes={waiting.lanes}
        complete={waiting.complete}
        open={waiting.open}
        onOpenChange={waiting.onOpenChange}
        onOpen={waiting.onOpen}
      />
      {busy && <Spinner size="sm" label={t('itemsLoading')} />}
      {onRetry && (
        <Button size="sm" variant="ghost" icon="RefreshCw" onClick={onRetry}>
          {t('recordEarlierFailed')}
        </Button>
      )}
    </ViewFilters>
  )
}

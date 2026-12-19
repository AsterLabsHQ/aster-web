import { useGridSearch, type GridSearchSignal } from '@aster/grid'
import {
  Menu,
  MenuItem,
  MenuSeparator,
  Popover,
  Stack,
  Tabs,
  TabList,
  Tab,
  TabPanel,
  TimelineCandidates,
  TimelineCandidateFilter,
  type TimelineItemCardPayload,
} from '@aster/ui'
import { type MouseEvent, useState } from 'react'
import type {
  TimelineBar,
  TimelineLinking,
  TimelineLinkChange,
  TimelineLinkCandidate,
  TimelineDependencyKind,
} from './types'

type Submit = (change: TimelineLinkChange, focusVisible: boolean) => void
type PickerProps = {
  barId: string
  side: 'predecessor' | 'successor'
  links: TimelineLinking
  submit: Submit
}
function candidateId(candidate: TimelineLinkCandidate) {
  return candidate.barId
}

function LinkPicker({ barId, side, links, submit }: PickerProps) {
  const [query, setQuery] = useState('')
  function search(text: string, signal: GridSearchSignal) {
    return links.search(barId, side, text, signal)
  }
  const { items, phase } = useGridSearch(query, search, candidateId)
  function results(kind: TimelineDependencyKind) {
    function pick(other: string, focusVisible: boolean) {
      const from = side === 'predecessor' ? other : barId
      const to = side === 'successor' ? other : barId
      submit({ type: 'add', from, to, kind }, focusVisible)
    }
    return (
      <TabPanel key={kind} value={kind} focusable={false}>
        <TimelineCandidates
          items={items}
          phase={phase}
          labels={links.labels}
          onPick={pick}
        />
      </TabPanel>
    )
  }
  return (
    <Stack className="gap-2">
      <TimelineCandidateFilter
        label={links.labels.searchLabel}
        query={query}
        onQuery={setQuery}
        phase={phase}
        searchingText={links.labels.searchingText}
      />
      <Tabs variant="segmented" defaultValue={links.kinds[0]?.kind}>
        <TabList label={links.labels.kindLabel}>
          {links.kinds.map(({ kind, label }) => (
            <Tab key={kind} value={kind}>
              {label}
            </Tab>
          ))}
        </TabList>
        {links.kinds.map(({ kind }) => results(kind))}
      </Tabs>
    </Stack>
  )
}

function AddLink({
  title,
  barId,
  side,
  links,
  submit,
}: PickerProps & { title: string }) {
  const [open, setOpen] = useState(false)
  const trigger = {
    label: links.labels.addLabel,
    icon: 'Plus',
    variant: 'ghost',
    size: 'sm',
  } as const
  return (
    <Popover trigger={trigger} title={title} open={open} onOpenChange={setOpen}>
      {open && (
        <LinkPicker
          key={barId}
          barId={barId}
          side={side}
          links={links}
          submit={submit}
        />
      )}
    </Popover>
  )
}

export function linkActions(
  bar: TimelineBar,
  links: TimelineLinking,
  resultKey: string,
  submit: Submit,
): NonNullable<TimelineItemCardPayload['linkActions']> {
  function add(side: PickerProps['side'], title: string) {
    if (bar.editable !== true) return null
    return (
      <AddLink
        key={resultKey}
        title={title}
        side={side}
        barId={bar.id}
        links={links}
        submit={submit}
      />
    )
  }
  function menu(dependencyId: string) {
    const { actionsLabel, removeLabel } = links.labels
    const trigger = {
      label: actionsLabel,
      icon: 'Ellipsis',
      iconOnly: true,
    } as const
    function remove(event: MouseEvent<HTMLElement>) {
      submit({ type: 'remove', dependencyId }, event.detail === 0)
    }
    function relation({ label, kind }: TimelineLinking['kinds'][number]) {
      function change(event: MouseEvent<HTMLElement>) {
        submit({ type: 'change', dependencyId, kind }, event.detail === 0)
      }
      return (
        <MenuItem key={kind} onSelect={change}>
          {label}
        </MenuItem>
      )
    }
    return (
      <Menu trigger={trigger} label={actionsLabel} align="end">
        {links.kinds.map(relation)}
        <MenuSeparator />
        <MenuItem tone="destructive" onSelect={remove}>
          {removeLabel}
        </MenuItem>
      </Menu>
    )
  }
  return {
    predecessor: add('predecessor', bar.detail.predecessorsLabel),
    successor: add('successor', bar.detail.successorsLabel),
    menu,
  }
}

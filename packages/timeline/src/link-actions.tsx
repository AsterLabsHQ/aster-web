import { isImeKeyEvent, useGridSearch } from '@aster/grid'
import {
  type SearchSignal,
  Menu,
  MenuItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  Popover,
  Tabs,
  TabList,
  Tab,
  TimelineCandidates,
  type TimelineItemCardPayload,
} from '@aster/ui'
import { type MouseEvent, useCallback, useState } from 'react'
import type {
  TimelineBar,
  TimelineDependencyKind,
  TimelineLinking,
  TimelineLinkChange,
  TimelineLinkCandidate,
} from './types'
import { assertLinkKinds, linkKindChange } from './linking'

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
  const source = links.search
  const search = useCallback(
    (text: string, signal: SearchSignal) => source(barId, side, text, signal),
    [source, barId, side],
  )
  const { items, phase } = useGridSearch(query, search, candidateId)
  const [kind, setKind] = useState<TimelineDependencyKind>(() =>
    assertLinkKinds(links.kinds),
  )
  function pick(other: string, focusVisible: boolean) {
    const from = side === 'predecessor' ? other : barId
    const to = side === 'successor' ? other : barId
    submit({ type: 'add', from, to, kind }, focusVisible)
  }
  function changeKind(value: string | null) {
    const next = links.kinds.find((item) => item.kind === value)
    if (next) setKind(next.kind)
  }
  return (
    <Tabs variant="segmented" value={kind} onValueChange={changeKind}>
      <TimelineCandidates
        items={items}
        phase={phase}
        labels={links.labels}
        query={query}
        onQuery={setQuery}
        isImeKey={isImeKeyEvent}
        onPick={pick}
        kind={kind}
      >
        <TabList label={links.labels.kindLabel}>
          {links.kinds.map((item) => (
            <Tab key={item.kind} value={item.kind}>
              {item.label}
            </Tab>
          ))}
        </TabList>
      </TimelineCandidates>
    </Tabs>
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
): TimelineItemCardPayload['linkActions'] {
  const { links: listed } = bar.detail
  if (!listed) return undefined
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
  function menu(dependencyId: string, current: string) {
    const { actionsLabel, kindLabel, removeLabel } = links.labels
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
        const request = linkKindChange(dependencyId, current, kind)
        if (request) submit(request, event.detail === 0)
      }
      return (
        <MenuRadioItem key={kind} value={kind} onSelect={change}>
          {label}
        </MenuRadioItem>
      )
    }
    return (
      <Menu trigger={trigger} label={actionsLabel} align="end">
        <MenuRadioGroup label={kindLabel} value={current}>
          {links.kinds.map(relation)}
        </MenuRadioGroup>
        <MenuSeparator />
        <MenuItem tone="destructive" onSelect={remove}>
          {removeLabel}
        </MenuItem>
      </Menu>
    )
  }
  return {
    predecessor: add('predecessor', listed.predecessorsLabel),
    successor: add('successor', listed.successorsLabel),
    menu,
  }
}

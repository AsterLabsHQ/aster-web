import { useMessages } from '@aster/i18n/stories'
import { NodeFlow, type FlowNode } from '@aster/node-flow'
import {
  Breadcrumb,
  Button,
  DetailDrawer,
  DrawerBody,
  EmptyState,
  Field,
  FieldList,
  IconButton,
  Inline,
  Menu,
  MenuItem,
  NodeCard,
  NodeOwners,
  Select,
  Stack,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Tag,
  TypeIcon,
  type ActivityEntry,
  type DetailDrawerProps,
  DrawerFooterBar,
  ItemPanel,
  ItemBody,
  ItemHeading,
  ItemSection,
  ItemSkeleton,
} from '@aster/ui'
import { useState } from 'react'
import { CommentFeed, CommentForm, type StoryComment } from './comments'
import type { Hue } from './story-locale'

type Props = Pick<
  DetailDrawerProps,
  'open' | 'onOpenChange' | 'returnFocus' | 'focusRequest'
> & {
  status: { label: string; hue: Hue }
  record: string
  title: string
  milestone: string
  related: { title: string; open: () => void }
  pending?: { mode: 'loading' | 'failed'; complete: () => void } | undefined
}

function Workflow({
  active,
  selected,
  select,
  complete,
}: {
  active: number
  selected: string
  select: (id: string) => void
  complete: () => void
}) {
  const t = useMessages()
  const stages = [
    t('flowDraft'),
    t('flowDesign'),
    t('flowVisual'),
    t('flowDevelopment'),
    t('flowTesting'),
    t('flowRelease'),
  ]
  const nodes = stages.map((name, i): FlowNode => ({
    id: String(i),
    name,
    state: i < active ? 'completed' : i === active ? 'active' : 'pending',
    stateText:
      i < active
        ? t('flowCompleted')
        : i === active
          ? t('gridInProgress')
          : t('flowPending'),
    hue: 'blue',
    milestone: i === stages.length - 1,
  }))
  const node = nodes.find((n) => n.id === selected)
  if (!node) throw Error('UNKNOWN_STAGE')
  return (
    <NodeFlow
      nodes={nodes}
      edges={nodes.slice(1).map(({ id }, i) => ({ from: String(i), to: id }))}
      label={t('flowWorkflow')}
      value={selected}
      onValueChange={select}
      follows={(names) => t('flowAfter', { names: names.join(', ') })}
    >
      <NodeCard
        level={3}
        name={node.name}
        state={{
          text: node.stateText,
          hue:
            node.state === 'completed'
              ? 'green'
              : node.state === 'active'
                ? 'blue'
                : 'gray',
        }}
        action={
          node.state === 'active'
            ? { label: t('flowComplete'), onSelect: complete }
            : undefined
        }
      >
        <FieldList columns={2}>
          <Field label={t('gridOwner')} emptyText={t('formEmpty')}>
            <NodeOwners
              owners={[
                {
                  id: 'maya',
                  person: { memberId: 'maya', name: t('gridPersonA') },
                },
              ]}
              emptyText={t('flowNone')}
            />
          </Field>
          <Field label={t('flowDue')} emptyText={t('formEmpty')}>
            {t('flowDate')}
          </Field>
        </FieldList>
      </NodeCard>
    </NodeFlow>
  )
}

function Details({
  related,
  milestone,
  priority,
  change,
}: {
  related: Props['related']
  milestone: string
  priority: string
  change: (p: string) => void
}) {
  const t = useMessages()
  const [editing, setEditing] = useState(false)
  const options = [
    { label: t('gridHigh'), value: 'high', hue: 'red' },
    { label: t('gridMedium'), value: 'medium', hue: 'orange' },
    { label: t('gridLow'), value: 'low', hue: 'gray' },
  ] as const
  const chosen = options.find((o) => o.value === priority)
  if (!chosen) throw Error('UNKNOWN_PRIORITY')
  const empty = t('formEmpty')
  return (
    <ItemPanel>
      <ItemSection title={t('drawerSummary')}>
        <FieldList columns={2}>
          <Field
            label={t('gridPriority')}
            emptyText={empty}
            edit={{
              editing,
              onEditingChange: setEditing,
              label: t('drawerEditPriority'),
              editor: (
                <Select
                  label={t('gridPriority')}
                  labelHidden
                  options={options}
                  value={priority}
                  onValueChange={(v) => {
                    change(v)
                    setEditing(false)
                  }}
                />
              ),
            }}
          >
            <Tag hue={chosen.hue}>{chosen.label}</Tag>
          </Field>
          <Field label={t('gridMilestone')} emptyText={empty}>
            {milestone}
          </Field>
          <Field label={t('gridEstimate')} emptyText={empty}>
            {t('gridHours', { count: 8 })}
          </Field>
          <Field label={t('gridTags')} emptyText={empty}>
            <Tag hue="blue">{t('gridWeb')}</Tag>
          </Field>
          <Field label={t('gridStart')} emptyText={empty}>
            {t('gridDate', { day: 12 })}
          </Field>
          <Field label={t('gridEnd')} emptyText={empty}>
            {t('gridDate', { day: 20 })}
          </Field>
        </FieldList>
      </ItemSection>
      <ItemSection title={t('formDescription')}>
        <p>{t('drawerDescription')}</p>
      </ItemSection>
      <ItemSection title={t('drawerAcceptance')}>
        <p>{t('drawerCriteria')}</p>
      </ItemSection>
      <ItemSection title={t('drawerRelated')}>
        <Inline>
          <Button variant="ghost" size="sm" icon="Link" onClick={related.open}>
            {related.title}
          </Button>
        </Inline>
      </ItemSection>
    </ItemPanel>
  )
}

const initial = {
  active: 2,
  priority: 'high',
  following: false,
  comments: [] as readonly StoryComment[],
  draft: '',
}
type Item = typeof initial

export function ItemDrawer({
  record,
  status,
  title,
  milestone,
  related,
  pending,
  ...frame
}: Props) {
  const t = useMessages()
  const [width, setWidth] = useState<number>()
  const [items, setItems] = useState(new Map<string, Item>())
  const item = items.get(record) ?? initial
  // The composer hands over its last text while another item opens.
  function update(change: (item: Item) => Partial<Item>) {
    setItems((all) => {
      const old = all.get(record) ?? initial
      return new Map(all).set(record, { ...old, ...change(old) })
    })
  }
  const started: ActivityEntry = {
    kind: 'change',
    id: 'started',
    icon: 'RefreshCw',
    actor: { kind: 'member', memberId: 'maya', name: t('gridPersonA') },
    text: t('drawerActivity'),
    time: { text: t('activityYesterday'), full: t('activityFull7') },
  }
  function feed(before: readonly ActivityEntry[]) {
    return (
      <CommentFeed
        before={before}
        comments={item.comments}
        onChange={(id, text) => {
          update(({ comments }) => ({
            comments: comments.map((one) =>
              one.id === id ? { id, text, edited: true } : one,
            ),
          }))
        }}
      />
    )
  }
  const [selection, setSelection] = useState<{ record: string; node: string }>()
  const select = (node: string) => {
    setSelection({ record, node })
  }
  const [section, setSection] = useState<{
    record: string
    value: string | null
  }>()
  return (
    <DetailDrawer
      open={frame.open}
      onOpenChange={frame.onOpenChange}
      focusRequest={frame.focusRequest}
      returnFocus={frame.returnFocus}
      title={[record, title].join(' ')}
      itemKey={record}
      width={width}
      onWidthChange={setWidth}
      labels={{
        close: t('close'),
        resize: t('drawerResize'),
      }}
      breadcrumb={
        <Breadcrumb
          label={t('pathLabel')}
          more={t('pathMore')}
          items={[
            { id: 'project', text: t('drawerProject') },
            { id: 'item', text: record },
          ]}
        />
      }
      actions={
        !pending ? (
          <>
            <IconButton
              icon="Star"
              label={t('iconButtonFollow')}
              pressed={item.following}
              onClick={() => {
                update(({ following }) => ({ following: !following }))
              }}
            />
            <Menu
              label={t('iconButtonMore')}
              trigger={{
                iconOnly: true,
                icon: 'Ellipsis',
                label: t('iconButtonMore'),
              }}
              align="end"
            >
              <MenuItem
                onSelect={() => {
                  select(String(Math.min(item.active, 5)))
                }}
              >
                {t('drawerShowWorkflow')}
              </MenuItem>
            </Menu>
          </>
        ) : (
          pending.mode === 'loading' && (
            <IconButton
              icon="RefreshCw"
              label={t('drawerLoad')}
              onClick={pending.complete}
            />
          )
        )
      }
    >
      <DrawerBody
        key={record}
        footer={
          !pending && (
            <DrawerFooterBar>
              <CommentForm
                text={item.draft}
                onTextChange={(draft) => {
                  update(() => ({ draft }))
                }}
                onSend={({ text }) => {
                  update(({ comments }) => ({
                    comments: [
                      ...comments,
                      { id: String(comments.length), text, edited: false },
                    ],
                  }))
                  setSection({ record, value: 'comments' })
                }}
              />
            </DrawerFooterBar>
          )
        }
      >
        {pending?.mode === 'failed' ? (
          <EmptyState
            level={2}
            icon="CircleAlert"
            title={t('drawerFailed')}
            action={{
              label: t('drawerRetry'),
              onClick: pending.complete,
            }}
          />
        ) : (
          <ItemBody>
            <Stack className="gap-2">
              <ItemHeading>{title}</ItemHeading>
              <Inline className="items-center gap-2">
                <TypeIcon type="requirement" size="sm" />
                {t('requirement')}
                <Tag hue={item.active === 6 ? 'green' : status.hue}>
                  {item.active === 6 ? t('gridDone') : status.label}
                </Tag>
              </Inline>
            </Stack>
            {pending ? (
              <ItemSkeleton label={t('drawerLoading')} />
            ) : (
              <>
                <Workflow
                  active={item.active}
                  selected={
                    selection?.record === record
                      ? selection.node
                      : String(Math.min(item.active, 5))
                  }
                  select={select}
                  complete={() => {
                    update(({ active }) => ({ active: active + 1 }))
                    setSelection(undefined)
                  }}
                />
                <Tabs
                  variant="section"
                  value={section?.record === record ? section.value : 'details'}
                  onValueChange={(value) => {
                    setSection({ record, value })
                  }}
                >
                  <TabList label={t('tabsSectionList')}>
                    <Tab value="details">{t('tabDetails')}</Tab>
                    <Tab value="activity">{t('tabActivity')}</Tab>
                    <Tab value="comments">{t('tabComments')}</Tab>
                  </TabList>
                  <TabPanel value="details" focusable={false}>
                    <Details
                      related={related}
                      milestone={milestone}
                      priority={item.priority}
                      change={(priority) => {
                        update(() => ({ priority }))
                      }}
                    />
                  </TabPanel>
                  <TabPanel value="activity" focusable={false}>
                    <ItemPanel>{feed([started])}</ItemPanel>
                  </TabPanel>
                  <TabPanel value="comments" focusable={false}>
                    <ItemPanel>{feed([])}</ItemPanel>
                  </TabPanel>
                </Tabs>
              </>
            )}
          </ItemBody>
        )}
      </DrawerBody>
    </DetailDrawer>
  )
}

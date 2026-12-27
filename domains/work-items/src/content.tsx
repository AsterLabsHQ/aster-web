import { useMessages } from '@aster/i18n/work-items'
import { NodeFlow } from '@aster/node-flow'
import {
  Field,
  FieldList,
  Inline,
  ItemBody,
  ItemPanel,
  ItemTitle,
  NodeCard,
  NodeOwners,
  Stack,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Tag,
} from '@aster/ui'
import {
  Fragment,
  useEffect,
  useEffectEvent,
  useState,
  type ReactNode,
} from 'react'
import { useCorrections } from './comments'
import { feedView } from './feed-part'
import { PartLoader } from './part-loader'
import type { FeedDetail } from './feed-view'
import { useDateTexts } from './dates'
import { FieldSection, type FieldsPage } from './drawer-fields'
import { arrange, type FieldGroup, type ItemLayout } from './layout'
import { toPerson, useOwnerOf } from './people'
import type { WorkItemDetail } from './types'
import { useItemTexts, WorkItemSections } from './texts'
import { datesOf } from './values'
import { useJoinValues } from './join-values'

type ItemDetail = FeedDetail &
  Pick<WorkItemDetail, 'workflow'> & {
    readonly item: Omit<WorkItemDetail['item'], 'type'>
  }

function Workflow({
  item,
  workflow,
  page,
}: {
  item: ItemDetail['item']
  workflow: NonNullable<ItemDetail['workflow']>
  page: FieldsPage
}) {
  const t = useMessages()
  const texts = useDateTexts(page.today)
  const joinValues = useJoinValues()
  const [chosen, setChosen] = useState(workflow.current)
  const [current, setCurrent] = useState(workflow.current)
  if (current !== workflow.current) {
    setCurrent(workflow.current)
    setChosen(workflow.current)
  }
  const node = workflow.nodes.find(({ id }) => id === chosen)
  const person = useOwnerOf(page.schema)(item)
  const { owner, schedule } = page.schema.roles
  const { end } = datesOf(item, schedule)
  if (!node) return null
  const active = node.state === 'active'
  return (
    <NodeFlow
      nodes={workflow.nodes}
      edges={workflow.edges}
      label={t('flowWorkflow')}
      value={chosen}
      onValueChange={setChosen}
      follows={(names) => t('flowAfter', { names: joinValues(names) })}
    >
      <NodeCard
        level={3}
        name={node.name}
        state={{
          text: node.stateText,
          hue: node.state === 'completed' ? 'green' : active ? 'blue' : 'gray',
        }}
        action={
          active
            ? {
                label: t('flowComplete'),
                onSelect: () => {
                  workflow.onComplete(node.id)
                },
              }
            : undefined
        }
      >
        <FieldList columns={2}>
          {owner !== undefined && (
            <Field label={t('gridOwner')} emptyText={t('formEmpty')}>
              <NodeOwners
                owners={
                  person ? [{ id: person.id, person: toPerson(person) }] : []
                }
                emptyText={t('boardUnassigned')}
              />
            </Field>
          )}
          {schedule !== undefined && (
            <Field label={t('flowDue')} emptyText={t('formEmpty')}>
              {end && texts.date(end)}
            </Field>
          )}
        </FieldList>
      </NodeCard>
    </NodeFlow>
  )
}

function Title({
  item: { id, title },
  page,
  onEditing,
}: {
  item: ItemDetail['item']
  page: FieldsPage
  onEditing: (open: boolean) => void
}) {
  const t = useMessages()
  const error = page.saves.refusal(id, 'title')
  const saving = page.saves.state(id, 'title') === 'pending'
  return (
    <ItemTitle
      label={t('gridTitle')}
      editLabel={t('itemsEditTitle')}
      requiredText={t('itemsTitleRequired')}
      error={error}
      savingText={saving ? t('gridSaving') : undefined}
      readOnly={page.locked?.title}
      onEditingChange={onEditing}
      onSave={(next) => {
        void page.saves.save(
          [{ id, field: 'title' }],
          [{ id, patch: { title: next } }],
        )
      }}
    >
      {title}
    </ItemTitle>
  )
}

// The project chose the ID, so it could be that of another tab.
const layoutTab = (id: string) => 'layout/' + id

// What another part of the app knows about the item.
export type ItemTab = {
  readonly id: string
  readonly label: string
  readonly content: ReactNode
}

// Everything about one item, in the drawer and on its own page.
export function WorkItemContent({
  detail,
  notices,
  page,
  kind,
  flow,
  tabs = [],
  layout,
  onEditing,
}: {
  detail: ItemDetail
  notices?: ReactNode
  page: FieldsPage
  // The type of the item, as the caller shows it.
  kind: ReactNode
  // The nodes that it passes, from another part of the app.
  flow?: ReactNode
  tabs?: readonly ItemTab[] | undefined
  // Without it, one tab shows all fields.
  layout?: ItemLayout | undefined
  // Whether an editor of the title or of a field is open.
  onEditing?: ((open: boolean) => void) | undefined
}) {
  const t = useMessages()
  const [section, setSection] = useState<string | null>('details')
  const activity = 'recordFeed' in detail || detail.activity !== undefined
  const { item } = detail
  const { people } = page.schema
  // For both tabs that show comments.
  const corrections = useCorrections(
    detail.onCorrect,
    t('recordCommentSending'),
  )
  const texts = useItemTexts(item, page.schema, page.saves)
  const [field, setField] = useState<string>()
  const editing = { field, onChange: setField }
  const [titleOpen, setTitleOpen] = useState(false)
  const busy = titleOpen || field !== undefined
  const tellEditing = useEffectEvent((open: boolean) => onEditing?.(open))
  useEffect(() => {
    tellEditing(busy)
  }, [busy])
  const {
    rest,
    tabs: [first, ...others],
  } = arrange(page.schema.fields, layout)
  const { mentions } = detail
  function sectionsOf(fields: FieldGroup['fields']) {
    return (
      <WorkItemSections
        item={item}
        fields={fields}
        mentions={mentions}
        corrections={texts}
        saves={page.saves}
      />
    )
  }
  const groupOf = ({ id, name, fields }: FieldGroup) => (
    <Fragment key={id}>
      <FieldSection
        title={name}
        fields={fields}
        item={item}
        page={page}
        editing={editing}
      />
      {sectionsOf(fields)}
    </Fragment>
  )
  const status = page.schema.statuses.find(({ id }) => id === item.status)
  return (
    <ItemBody>
      {notices}
      <Stack className="gap-2">
        <Title
          key={Number(page.locked?.title === true)}
          item={item}
          page={page}
          onEditing={setTitleOpen}
        />
        <Inline className="items-center gap-2">
          {kind}
          {status && (
            <Tag hue={status.hue} variant={status.variant}>
              {status.label}
            </Tag>
          )}
        </Inline>
      </Stack>
      {detail.workflow && (
        <Workflow item={item} workflow={detail.workflow} page={page} />
      )}
      {flow}
      <Tabs variant="section" value={section} onValueChange={setSection}>
        <TabList label={t('tabsSectionList')}>
          <Tab value="details">{first?.name ?? t('tabDetails')}</Tab>
          {others.map(({ id, name }) => (
            <Tab key={id} value={layoutTab(id)}>
              {name}
            </Tab>
          ))}
          {activity && <Tab value="activity">{t('tabActivity')}</Tab>}
          <Tab value="comments">{t('tabComments')}</Tab>
          {tabs.map(({ id, label }) => (
            <Tab key={id} value={id}>
              {label}
            </Tab>
          ))}
        </TabList>
        <TabPanel value="details" focusable={false}>
          <ItemPanel>
            <FieldSection
              title={t('drawerSummary')}
              fields={rest}
              status={detail}
              item={item}
              page={page}
              editing={editing}
            />
            {sectionsOf(rest)}
            {first?.groups.map(groupOf)}
          </ItemPanel>
        </TabPanel>
        {others.map(({ id, groups }) => (
          <TabPanel key={id} value={layoutTab(id)} focusable={false}>
            <ItemPanel>{groups.map(groupOf)}</ItemPanel>
          </TabPanel>
        ))}
        {activity && (
          <TabPanel value="activity" focusable={false}>
            <ItemPanel>
              <PartLoader
                part={feedView}
                context={{ detail, corrections, people, activity: true }}
              />
            </ItemPanel>
          </TabPanel>
        )}
        <TabPanel value="comments" focusable={false}>
          <ItemPanel>
            <PartLoader
              part={feedView}
              context={{ detail, corrections, people, activity: false }}
            />
          </ItemPanel>
        </TabPanel>
        {tabs.map(({ id, content }) => (
          <TabPanel key={id} value={id} focusable={false}>
            <ItemPanel>{content}</ItemPanel>
          </TabPanel>
        ))}
      </Tabs>
    </ItemBody>
  )
}

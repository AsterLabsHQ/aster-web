import { useMessages } from '@aster/i18n'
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
  Spinner,
  Stack,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Tag,
} from '@aster/ui'
import { Suspense, useState, type ReactNode } from 'react'
import { Feed, useCorrections } from './comments'
import { useDateTexts } from './dates'
import { WorkItemFields, type FieldsPage } from './drawer-fields'
import { toPerson, useOwnerOf } from './people'
import type { WorkItemDetail } from './types'
import { useItemTexts, WorkItemTexts } from './texts'
import { datesOf } from './values'
import { useViewLabels } from './view-labels'

type ItemDetail = Pick<
  WorkItemDetail,
  | 'workflow'
  | 'activity'
  | 'comments'
  | 'earlier'
  | 'emptyText'
  | 'mentions'
  | 'onCorrect'
> & {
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
  const { joinValues } = useViewLabels()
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
}: {
  item: ItemDetail['item']
  page: FieldsPage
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

// Everything about one item, in the drawer and on its own page.
export function WorkItemContent({
  detail,
  page,
  kind,
  workTime,
}: {
  detail: ItemDetail
  page: FieldsPage
  // The type of the item, as the caller shows it.
  kind: ReactNode
  // Shown in the work time tab when the caller supplies it.
  workTime?: ReactNode
}) {
  const t = useMessages()
  const [section, setSection] = useState<string | null>('details')
  const activeSection =
    section === 'work-time' && workTime === undefined ? 'details' : section
  const { item } = detail
  const { people } = page.schema
  // For both tabs that show comments.
  const corrections = useCorrections(
    detail.onCorrect,
    t('recordCommentSending'),
  )
  const texts = useItemTexts(item, page.schema, page.saves)
  const status = page.schema.statuses.find(({ id }) => id === item.status)
  return (
    <ItemBody>
      <Stack className="gap-2">
        <Title item={item} page={page} />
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
      <Tabs variant="section" value={activeSection} onValueChange={setSection}>
        <TabList label={t('tabsSectionList')}>
          <Tab value="details">{t('tabDetails')}</Tab>
          {detail.activity && <Tab value="activity">{t('tabActivity')}</Tab>}
          <Tab value="comments">{t('tabComments')}</Tab>
          {workTime !== undefined && (
            <Tab value="work-time">{t('workTimeTab')}</Tab>
          )}
        </TabList>
        <TabPanel value="details" focusable={false}>
          <ItemPanel>
            <WorkItemFields
              item={item}
              page={page}
              mentions={detail.mentions}
            />
            <WorkItemTexts
              item={item}
              schema={page.schema}
              mentions={detail.mentions}
              corrections={texts}
            />
          </ItemPanel>
        </TabPanel>
        {detail.activity && (
          <TabPanel value="activity" focusable={false}>
            <ItemPanel>
              <Feed
                detail={detail}
                corrections={corrections}
                people={people}
                part="all"
              />
            </ItemPanel>
          </TabPanel>
        )}
        <TabPanel value="comments" focusable={false}>
          <ItemPanel>
            <Feed
              detail={detail}
              corrections={corrections}
              people={people}
              part="comments"
            />
          </ItemPanel>
        </TabPanel>
        {workTime !== undefined && (
          <TabPanel value="work-time" focusable={false}>
            <ItemPanel>
              {activeSection === 'work-time' && (
                <Suspense fallback={<Spinner label={t('placesLoading')} />}>
                  {workTime}
                </Suspense>
              )}
            </ItemPanel>
          </TabPanel>
        )}
      </Tabs>
    </ItemBody>
  )
}

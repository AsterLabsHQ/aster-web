import { useMessages } from '@aster/i18n'
import { NodeFlow } from '@aster/node-flow'
import {
  Breadcrumb,
  DetailDrawer,
  DrawerFooterBar,
  Field,
  FieldList,
  IconButton,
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
  TypeIcon,
  type DetailDrawerProps,
} from '@aster/ui'
import { useState } from 'react'
import { CommentForm, Feed } from './comments'
import { useDateTexts } from './dates'
import { WorkItemFields } from './drawer-fields'
import { toPerson, useOwnerOf } from './people'
import { useTypeLabel } from './type-label'
import { useViewLabels } from './view-labels'
import type {
  WorkItemDetail,
  WorkItemsPageProps,
  WorkItemsSource,
} from './types'
import type { Saves } from './use-saves'
import { datesOf } from './values'

type Page = Pick<WorkItemsSource, 'schema' | 'today' | 'calendar' | 'locale'> &
  Pick<WorkItemsPageProps, 'space' | 'title'> & { readonly saves: Saves }

function Workflow({ detail, page }: { detail: WorkItemDetail; page: Page }) {
  const t = useMessages()
  const texts = useDateTexts(page.today)
  const { workflow, item } = detail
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

function Title({ detail, page }: { detail: WorkItemDetail; page: Page }) {
  const t = useMessages()
  const { id, title } = detail.item
  const error = page.saves.refusal(id, 'title')
  const saving = page.saves.state(id, 'title') === 'pending'
  return (
    <ItemTitle
      label={t('gridTitle')}
      editLabel={t('itemsEditTitle')}
      requiredText={t('itemsTitleRequired')}
      error={error}
      savingText={saving ? t('gridSaving') : undefined}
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

function Content({ detail, page }: { detail: WorkItemDetail; page: Page }) {
  const t = useMessages()
  const typeLabel = useTypeLabel()
  const [section, setSection] = useState<string | null>('details')
  const { item } = detail
  const { people } = page.schema
  const status = page.schema.statuses.find(({ id }) => id === item.status)
  return (
    <ItemBody>
      <Stack className="gap-2">
        <Title detail={detail} page={page} />
        <Inline className="items-center gap-2">
          <TypeIcon type={item.type} size="sm" />
          {typeLabel(item.type)}
          {status && (
            <Tag hue={status.hue} variant={status.variant}>
              {status.label}
            </Tag>
          )}
        </Inline>
      </Stack>
      <Workflow detail={detail} page={page} />
      <Tabs variant="section" value={section} onValueChange={setSection}>
        <TabList label={t('tabsSectionList')}>
          <Tab value="details">{t('tabDetails')}</Tab>
          <Tab value="activity">{t('tabActivity')}</Tab>
          <Tab value="comments">{t('tabComments')}</Tab>
        </TabList>
        <TabPanel value="details" focusable={false}>
          <ItemPanel>
            <WorkItemFields item={item} page={page} />
          </ItemPanel>
        </TabPanel>
        <TabPanel value="activity" focusable={false}>
          <ItemPanel>
            <Feed detail={detail} people={people} part="all" />
          </ItemPanel>
        </TabPanel>
        <TabPanel value="comments" focusable={false}>
          <ItemPanel>
            <Feed detail={detail} people={people} part="comments" />
          </ItemPanel>
        </TabPanel>
      </Tabs>
    </ItemBody>
  )
}

export function WorkItemDrawer({
  detail,
  page,
  onClose,
  focusRequest,
  returnFocus,
}: {
  detail: WorkItemDetail | undefined
  page: Page
  onClose: () => void
} & Pick<DetailDrawerProps, 'focusRequest' | 'returnFocus'>) {
  const t = useMessages()
  const [width, setWidth] = useState<number>()
  const [last, setLast] = useState(detail)
  // The drawer still shows its item while it slides out.
  if (detail && detail !== last) setLast(detail)
  const shown = detail ?? last
  if (!shown) return null
  const { item } = shown
  return (
    <DetailDrawer
      open={detail !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={[item.key, item.title].join(' ')}
      itemKey={item.id}
      width={width}
      onWidthChange={setWidth}
      focusRequest={focusRequest}
      returnFocus={returnFocus}
      labels={{ close: t('close'), resize: t('drawerResize') }}
      breadcrumb={
        <Breadcrumb
          label={t('pathLabel')}
          more={t('pathMore')}
          items={[
            { id: 'space', text: page.space },
            { id: 'type', text: page.title },
            { id: 'item', text: item.key },
          ]}
        />
      }
      actions={
        <IconButton
          icon="Star"
          label={t('iconButtonFollow')}
          pressed={shown.following}
          onClick={() => {
            shown.onFollowingChange(!shown.following)
          }}
        />
      }
      footer={
        <DrawerFooterBar>
          <CommentForm
            key={item.id}
            detail={shown}
            people={page.schema.people}
            text={shown.draft}
            onTextChange={shown.onDraftChange}
            onSend={shown.onComment}
          />
        </DrawerFooterBar>
      }
    >
      <Content key={item.id} detail={shown} page={page} />
    </DetailDrawer>
  )
}

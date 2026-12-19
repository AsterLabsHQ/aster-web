import { useMessages } from '@aster/i18n'
import {
  AgentAvatar,
  Avatar,
  AvatarGroup,
  Block,
  Button,
  DateRangePicker,
  Field,
  FieldList,
  GridValue,
  Inline,
  Input,
  SearchSelect,
  Tag,
  Textarea,
  type Choice,
  type DateRangePickerProps,
  type FieldProps,
} from '@aster/ui'
import { FormDateAnchor } from '@aster/ui/foundations'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor } from 'storybook/test'
import { useState, type ReactNode } from 'react'
import { useDateConfig } from './date-examples'
import {
  formArgs,
  FormExample,
  popupGone,
  useFormChoices,
  type FormArgs,
} from './form-examples'

type Dates = { start: string; end: string }
function Schedule({
  locale,
  value,
  onChange,
  onClose,
}: {
  locale: FormArgs['locale']
  value: Dates
  onClose: () => void
  onChange: (dates: Dates) => void
}) {
  const t = useMessages()
  const config = useDateConfig(locale)
  const [anchor, setAnchor] = useState<DateRangePickerProps['anchor']>(null)
  const [draft, setDraft] = useState(value)
  return (
    <>
      <FormDateAnchor attach={setAnchor}>
        <GridValue tone="date">{t('timelineDateRange', value)}</GridValue>
      </FormDateAnchor>
      {anchor && (
        <DateRangePicker
          anchor={anchor}
          label={t('gridSchedule')}
          locale={locale}
          weekStartsOn={config.weekStartsOn}
          today={config.today}
          calendar={config.calendar}
          labels={config.labels}
          startText={draft.start}
          endText={draft.end}
          returnFocus
          commitOnPick
          onChange={(start, end, commit) => {
            setDraft({ start, end })
            if (commit) {
              onChange({ start, end })
              onClose()
            }
          }}
          onExit={(reason) => {
            if (reason !== 'escape') onChange(draft)
            onClose()
          }}
        />
      )}
    </>
  )
}

function Person({ item }: { item: Choice }) {
  return (
    <Inline className="items-center gap-1">
      {item.kind === 'person' && item.agent === true ? (
        <AgentAvatar name={item.label} decorative />
      ) : (
        <Avatar memberId={item.id} name={item.label} decorative />
      )}
      {item.label}
    </Inline>
  )
}

function WorkItem({ locale }: { locale: FormArgs['locale'] }) {
  const t = useMessages()
  const { statuses, labels, people, directory } = useFormChoices()
  const [active, setActive] = useState<string | null>(null)
  const [title, setTitle] = useState(t('gridReports'))
  const [notes, setNotes] = useState(t('formNotes'))
  const [status, setStatus] = useState<Choice | null>(statuses[1])
  const [owner, setOwner] = useState<Choice | null>(people[0])
  const [reviewers, setReviewers] = useState<readonly Choice[]>([
    people[0],
    people[1],
    people[3],
  ])
  const [dates, setDates] = useState({ start: '2026-12-11', end: '2026-12-22' })
  const [link, setLink] = useState(t('gridPlan'))
  const [milestone, setMilestone] = useState('')
  const empty = t('formEmpty')
  function popupChanged(open: boolean) {
    if (!open) setActive(null)
  }
  function edit(
    field: string,
    editor: ReactNode,
    via: 'value' | 'button' = 'value',
  ): NonNullable<FieldProps['edit']> {
    return {
      label: t('formEdit', { field: field.toLowerCase() }),
      editing: active === field,
      onEditingChange: (editing) => {
        setActive(editing ? field : null)
      },
      editor,
      via,
    }
  }
  function text(
    label: string,
    value: string,
    onChange: (value: string) => void,
  ) {
    return (
      <Input
        label={label}
        labelHidden
        size="md"
        value={value}
        onChange={onChange}
      />
    )
  }
  return (
    <>
      <section id="release-plan">
        <Block
          title={t('formDetails')}
          type="task"
          actions={
            <Button
              size="sm"
              onClick={() => {
                setActive(null)
              }}
            >
              {t('buttonSecondary')}
            </Button>
          }
        >
          <FieldList>
            <Field
              label={t('gridTitle')}
              emptyText={empty}
              edit={edit(t('gridTitle'), text(t('gridTitle'), title, setTitle))}
            >
              {title || null}
            </Field>
            <Field
              label={t('gridStatus')}
              emptyText={empty}
              edit={edit(
                t('gridStatus'),
                <SearchSelect
                  defaultOpen
                  onOpenChange={popupChanged}
                  label={t('gridStatus')}
                  labelHidden
                  placeholder={empty}
                  items={statuses}
                  labels={labels}
                  value={status}
                  onValueChange={setStatus}
                />,
              )}
            >
              {status?.kind === 'option' && status.hue ? (
                <Tag hue={status.hue} variant={status.variant}>
                  {status.label}
                </Tag>
              ) : null}
            </Field>
            <Field
              label={t('gridPriority')}
              emptyText={empty}
              status={{ kind: 'saving', label: t('gridSaving') }}
            >
              <Tag hue="orange">{t('gridHigh')}</Tag>
            </Field>
            <Field
              multiline
              label={t('formDescription')}
              emptyText={empty}
              edit={edit(
                t('formDescription'),
                <div>
                  <Textarea
                    fit="content"
                    label={t('formDescription')}
                    labelHidden
                    value={notes}
                    onValueChange={setNotes}
                  />
                </div>,
              )}
            >
              {notes}
            </Field>
            <Field
              label={t('formLink')}
              emptyText={empty}
              edit={edit(
                t('formLink'),
                text(t('formLink'), link, setLink),
                'button',
              )}
            >
              {link ? (
                <a href="#release-plan">
                  <GridValue tone="link">{link}</GridValue>
                </a>
              ) : null}
            </Field>
            <Field
              label={t('gridMilestone')}
              emptyText={empty}
              required={t('formRequired')}
              edit={edit(
                t('gridMilestone'),
                text(t('gridMilestone'), milestone, setMilestone),
              )}
            >
              {milestone || null}
            </Field>
          </FieldList>
        </Block>
      </section>
      <Block title={t('formPeople')}>
        <FieldList>
          <Field
            label={t('gridOwner')}
            emptyText={empty}
            edit={edit(
              t('gridOwner'),
              <SearchSelect
                defaultOpen
                onOpenChange={popupChanged}
                label={t('gridOwner')}
                labelHidden
                placeholder={empty}
                items={people}
                labels={directory}
                value={owner}
                onValueChange={setOwner}
                allowClear
              />,
            )}
          >
            {owner ? <Person item={owner} /> : null}
          </Field>
          <Field
            label={t('gridReviewers')}
            emptyText={empty}
            edit={edit(
              t('gridReviewers'),
              <SearchSelect
                defaultOpen
                onOpenChange={popupChanged}
                multiple
                label={t('gridReviewers')}
                labelHidden
                placeholder={empty}
                items={people}
                labels={directory}
                value={reviewers}
                onValueChange={setReviewers}
                allowClear
              />,
            )}
          >
            {reviewers.length ? (
              <AvatarGroup
                people={reviewers.map((item) => ({
                  memberId: item.id,
                  name: item.label,
                  agent: item.kind === 'person' && item.agent === true,
                }))}
                label={t('avatarParticipants', {
                  names: new Intl.ListFormat(locale).format(
                    reviewers.map((item) => item.label),
                  ),
                })}
                overflowText={directory.overflowText}
                overflowLabel={directory.overflowLabel}
              />
            ) : null}
          </Field>
          <Field
            label={t('gridSchedule')}
            emptyText={empty}
            edit={edit(
              t('gridSchedule'),
              <Schedule
                locale={locale}
                value={dates}
                onChange={setDates}
                onClose={() => {
                  setActive(null)
                }}
              />,
            )}
          >
            <GridValue tone="date">{t('timelineDateRange', dates)}</GridValue>
          </Field>
          <Field
            label={t('gridEstimate')}
            emptyText={empty}
            status={{ kind: 'error', text: t('gridFailure') }}
          >
            {t('gridHours', { count: 8 })}
          </Field>
        </FieldList>
      </Block>
    </>
  )
}

function Example(settings: FormArgs) {
  return (
    <FormExample settings={settings} width="details">
      <WorkItem locale={settings.locale} />
    </FormExample>
  )
}
const meta = {
  title: 'UI/Field',
  component: Example,
  args: formArgs,
} satisfies Meta<typeof Example>
export default meta
export const Details: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const title = canvas.getByRole('button', {
      name: zh ? /^编辑标题/ : /^Edit title/,
    })
    await userEvent.click(title)
    await expect(
      canvas.getByRole('textbox', { name: zh ? '标题' : 'Title' }),
    ).toHaveFocus()
    const save = canvas.getByRole('button', {
      name: zh ? '保存草稿' : 'Save draft',
    })
    await userEvent.click(save)
    await expect(save).toHaveFocus()
    await expect(canvas.queryByRole('textbox')).toBeNull()
    await userEvent.keyboard('{Tab}{Tab}{Tab}{Tab}')
    await expect(canvas.getByRole('link')).toHaveFocus()
    await userEvent.tab()
    const editLink = zh ? '编辑链接' : 'Edit link'
    await expect(canvas.getByRole('button', { name: editLink })).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await expect(
      canvas.getByRole('textbox', { name: zh ? '链接' : 'Link' }),
    ).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    await waitFor(async () => {
      await expect(canvas.getByRole('button', { name: editLink })).toHaveFocus()
    })
    const date = zh ? /^编辑排期/ : /^Edit schedule/
    await userEvent.click(canvas.getByRole('button', { name: date }))
    const start = await canvas.findByRole('textbox', {
      name: zh ? '开始' : 'Start',
    })
    await waitFor(async () => {
      await expect(start).toHaveFocus()
    })
    await userEvent.keyboard('{Escape}')
    await waitFor(async () => {
      await expect(canvas.getByRole('button', { name: date })).toHaveFocus()
    })
    await popupGone(canvas)
  },
}

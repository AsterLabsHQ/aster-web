import { useMessages } from '@aster/i18n/project-settings'
import { Input, SearchSelect, Tag } from '@aster/ui'
import { useState } from 'react'
import type { Field, ItemType } from '../api'
import { choiceOf, useSelectLabels } from '../choices'
import { kindOf } from '../fields/kinds'
import { deciders, firstAsked, hasNeedChoice } from '../forms/asked'
import { AskedRow } from '../forms/asked-row'
import { OrderedEditor } from '../ordered-editor'
import {
  askedIn,
  fieldLine,
  hasViews,
  headingsIn,
  newGroup,
  newTab,
  type PageLine,
} from './form'
import { headingText, namelessHeading } from './texts'

// The server takes no more in one page and in one tab.
const mostTabs = 12
const mostGroups = 24

// The tabs, groups and fields of the page, one below the other as people see them.
export function PageLines({
  type,
  fields,
  lines,
  disabled,
  newId,
  onChange,
}: {
  readonly type: ItemType
  readonly fields: readonly Field[]
  readonly lines: readonly PageLine[]
  readonly disabled: boolean
  readonly newId: () => string
  readonly onChange: (lines: readonly PageLine[]) => void
}) {
  const t = useMessages()
  const labels = useSelectLabels()
  const [focus, setFocus] = useState<object>()
  const asked = askedIn(lines)
  const rest = fields.filter(
    (field) => !asked.some(({ id }) => id === field.id),
  )
  const { tabs, groups } = headingsIn(lines)
  function nameOf(line: PageLine, number: number) {
    if (line.kind === 'field')
      return fields.find(({ id }) => id === line.asked.id)?.name ?? line.id
    return line.name.trim() || namelessHeading(t, line.kind, number)
  }
  return (
    <OrderedEditor
      label={t('pageLines')}
      adds={[
        {
          label: t('pageGroupAdd'),
          full: groups >= mostGroups,
          newItem: () => newGroup(newId()),
        },
        {
          label: t('pageTabAdd'),
          full: tabs >= mostTabs,
          newItem: () => newTab(newId()),
        },
      ]}
      disabled={disabled}
      items={lines}
      nameOf={nameOf}
      isFixed={hasViews}
      canFocusItem={(line) =>
        line.kind !== 'field' ||
        hasNeedChoice(
          type,
          fields.find((one) => one.id === line.asked.id),
          line.asked.id,
        )
      }
      onChange={onChange}
      onEmpty={() => {
        setFocus({})
      }}
      renderItem={({ item, name, focusRequest, onChange: change, onEnter }) =>
        item.kind === 'field' ? (
          <AskedRow
            controls={{
              item: item.asked,
              name,
              focusRequest,
              onEnter,
              onChange: (next) => {
                change({ ...item, asked: next })
              },
            }}
            type={type}
            field={fields.find(({ id }) => id === item.asked.id)}
            fields={deciders(fields, type, asked, item.asked.id)}
            disabled={disabled}
          />
        ) : (
          <div className="flex w-full min-w-0 items-center gap-2">
            <Tag hue="gray">{t(headingText(item.kind))}</Tag>
            <div className="w-full min-w-0">
              <Input
                label={t('pageNameOf', { name })}
                labelHidden
                size="md"
                value={item.name}
                onChange={(next) => {
                  change({ ...item, name: next })
                }}
                focusRequest={focusRequest}
              />
            </div>
          </div>
        )
      }
    >
      <SearchSelect
        label={t('askedAdd')}
        labelHidden
        placeholder={t('askedAdd')}
        items={rest.map(({ id, name, kind }) =>
          choiceOf(id, name, kindOf(kind).icon),
        )}
        value={null}
        disabled={disabled || rest.length === 0}
        labels={labels}
        focusRequest={focus}
        onValueChange={(choice) => {
          if (choice)
            onChange([...lines, fieldLine(firstAsked(type, choice.id))])
        }}
      />
    </OrderedEditor>
  )
}

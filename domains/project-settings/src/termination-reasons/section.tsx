import { useMessages } from '@aster/i18n/project-settings'
import { Checkbox, Description, Input } from '@aster/ui'
import { useState } from 'react'
import type { ItemType, TerminationReason } from '../api'
import { EditDialog } from '../edit-dialog'
import { longestName } from '../limits'
import { OrderedEditor } from '../ordered-editor'
import type { SectionProps } from '../section-props'
import { TypeList, type TypeDialog } from '../type-list'
import { editReasons, mergeReasons, mostReasons, reasonProblem } from './edit'

export function ReasonsSection({ api, settings, save }: SectionProps) {
  const t = useMessages()
  return (
    <TypeList
      settings={settings}
      partOf={(_, type) => type.terminationReasons ?? []}
      label={t('typeReasons')}
      description={t('typeReasonsDetail')}
      detailOf={(reasons) =>
        t('typeReasonCount', {
          count: reasons.filter(({ disabled }) => disabled !== true).length,
        })
      }
      renderDialog={(type, dialog) => (
        <ReasonsDialog
          type={type}
          dialog={dialog}
          newId={api.newId}
          save={save}
        />
      )}
    />
  )
}

function ReasonsDialog({
  type,
  dialog,
  newId,
  save,
}: {
  readonly type: ItemType
  readonly dialog: TypeDialog
  readonly newId: () => string
} & Pick<SectionProps, 'save'>) {
  const t = useMessages()
  const [opened] = useState(type)
  const [reasons, setReasons] = useState(opened.terminationReasons ?? [])
  const merged = mergeReasons(opened, type, reasons)
  const problem = reasonProblem(merged)
  const error =
    problem === 'name'
      ? t('typeReasonNames', { most: longestName })
      : problem === 'duplicate'
        ? t('typeReasonDuplicate')
        : problem === 'count'
          ? t('typeReasonLimit', { most: mostReasons })
          : undefined
  return (
    <EditDialog
      dialog={dialog}
      title={t('typeReasonsEdit', { type: type.name })}
      values={reasons}
      invalid={error !== undefined}
      commit={() => editReasons(opened, reasons)}
      save={save}
    >
      {({ tried, pending }) => (
        <>
          <Description>{t('typeReasonsHint')}</Description>
          <OrderedEditor<TerminationReason>
            label={t('typeReasons')}
            disabled={pending}
            items={reasons}
            error={tried ? error : undefined}
            adds={[
              {
                label: t('typeReasonAdd'),
                full: merged.length >= mostReasons,
                newItem: () => ({ id: newId(), name: '' }),
              },
            ]}
            isFixed={() => false}
            nameOf={({ name }, number) =>
              name.trim() || t('typeReasonNumber', { number })
            }
            onChange={setReasons}
            renderItem={({ item, name, focusRequest, onChange, onEnter }) => (
              <div className="flex w-full min-w-0 items-center gap-2">
                <div className="w-full min-w-0">
                  <Input
                    label={t('optionName', { name })}
                    labelHidden
                    value={item.name}
                    disabled={pending}
                    onChange={(next) => {
                      onChange({ ...item, name: next })
                    }}
                    onEnter={onEnter}
                    focusRequest={focusRequest}
                  />
                </div>
                <Checkbox
                  label={t('typeReasonEnabled')}
                  disabled={pending}
                  checked={item.disabled !== true}
                  onCheckedChange={(enabled) => {
                    onChange({ ...item, disabled: !enabled })
                  }}
                />
              </div>
            )}
          />
        </>
      )}
    </EditDialog>
  )
}

import { useMessages } from '@aster/i18n/automation'
import { Description, SearchSelect } from '@aster/ui'
import { useSelectLabels } from '../../choices'
import type { StepProps } from '../entry'
import { partChoices } from '../part-choice'
import { MessageFields } from './message-fields'

export function ChannelMessage({
  context,
  value,
  disabled,
  showErrors,
  onChange,
}: StepProps) {
  const t = useMessages()
  const labels = useSelectLabels()
  const { channels } = context.definition
  const { channelId } = value
  const hasChannel = channelId !== undefined && channelId !== ''
  const { items, selected } = partChoices(
    channels.map(({ id, name, kind }) => ({
      id,
      name: t(kind === 'webhook' ? 'thenWebhook' : 'thenFeishu', { name }),
    })),
    hasChannel ? [channelId] : [],
    t('thenChannelMissing'),
  )
  return (
    <>
      <SearchSelect
        label={t('thenDestination')}
        labels={labels}
        items={items}
        value={selected[0] ?? null}
        placeholder={t('thenChooseChannel')}
        disabled={disabled}
        error={
          hasChannel && !channels.some((one) => one.id === channelId)
            ? t('autoChannelGone')
            : showErrors && !hasChannel
              ? t('thenChooseChannel')
              : undefined
        }
        onValueChange={(choice) => {
          if (choice) onChange({ ...value, channelId: choice.id })
        }}
      />
      <Description>{t('thenChannelHint')}</Description>
      <MessageFields
        value={value}
        context={context}
        disabled={disabled}
        showErrors={showErrors}
        onChange={onChange}
      />
    </>
  )
}

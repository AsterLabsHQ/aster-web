import { useMessages } from '@aster/i18n/stories'
import { RadioGroup, Switch } from '@aster/ui'
import { User, LayoutGrid, House } from '@aster/ui/icons'
import { useState } from 'react'

export function SwitchExamples() {
  const t = useMessages()
  const [owners, setOwners] = useState(false)
  const [digest, setDigest] = useState(true)
  const [alerts, setAlerts] = useState(false)
  return (
    <>
      <Switch
        label={t('notifyOwners')}
        description={t('notifyOwnersHint')}
        checked={owners}
        onCheckedChange={setOwners}
      />
      <Switch
        label={t('notifyDigest')}
        checked={digest}
        onCheckedChange={setDigest}
      />
      <Switch
        label={t('notifyComments')}
        checked
        pending={t('gridSaving')}
        onCheckedChange={setOwners}
      />
      <Switch
        label={t('notifyApprovals')}
        checked
        unavailable={t('notifyRequired')}
        onCheckedChange={setDigest}
      />
      <Switch
        label={t('notifyHidden')}
        labelHidden
        checked={alerts}
        onCheckedChange={setAlerts}
      />
    </>
  )
}

export function AccessCards() {
  const t = useMessages()
  const [visibility, setVisibility] = useState('space')
  return (
    <RadioGroup
      label={t('choiceVisibility')}
      value={visibility}
      onValueChange={setVisibility}
      layout="cards"
      options={[
        {
          value: 'private',
          label: t('choicePrivate'),
          description: t('choicePrivateDetail'),
          icon: <User />,
        },
        {
          value: 'space',
          label: t('choiceSpace'),
          description: t('choiceSpaceDetail'),
          icon: <LayoutGrid />,
        },
        {
          value: 'org',
          label: t('choiceOrganization'),
          unavailable: t('choiceRestricted'),
          icon: <House />,
        },
      ]}
    />
  )
}

export function RadioExamples() {
  const t = useMessages()
  const [delivery, setDelivery] = useState('email')
  const [frequency, setFrequency] = useState('daily')
  const [replies, setReplies] = useState<string>()
  return (
    <>
      <RadioGroup
        label={t('choiceDelivery')}
        value={delivery}
        onValueChange={setDelivery}
        options={[
          { value: 'email', label: t('choiceEmail') },
          {
            value: 'sms',
            label: t('choiceSms'),
            unavailable: t('choicePhoneRequired'),
          },
          { value: 'inbox', label: t('choiceInbox') },
        ]}
      />
      <AccessCards />
      <RadioGroup
        label={t('choiceFrequency')}
        value={frequency}
        onValueChange={setFrequency}
        disabled
        options={[
          { value: 'daily', label: t('choiceDaily') },
          { value: 'weekly', label: t('choiceWeekly') },
        ]}
      />
      <RadioGroup
        label={t('choiceReply')}
        labelHidden
        value={replies}
        onValueChange={setReplies}
        error={replies === undefined ? t('choiceReplyError') : ''}
        options={[
          { value: 'all', label: t('choiceAll') },
          { value: 'mentions', label: t('choiceMentions') },
        ]}
      />
    </>
  )
}

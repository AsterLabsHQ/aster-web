import { useMessages } from '@aster/i18n/web'
import { Block, Switch } from '@aster/ui'
import { useLookChoices } from './look'

export function PersonalAppearance() {
  const t = useMessages()
  const choices = useLookChoices()
  return (
    <Block title={t('personalAppearance')}>
      <div className="grid gap-3">
        {choices.map(({ name, checked, change }) => (
          <Switch
            key={name}
            label={t(name)}
            checked={checked}
            onCheckedChange={change}
          />
        ))}
      </div>
    </Block>
  )
}

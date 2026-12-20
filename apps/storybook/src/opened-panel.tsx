import { useMessages } from '@aster/i18n'
import { Button, Inline } from '@aster/ui'

export function OpenedPanel({
  title,
  previous,
  next,
  close,
}: {
  title: string
  previous: (() => void) | undefined
  next: (() => void) | undefined
  close: () => void
}) {
  const t = useMessages()
  return (
    <Inline className="items-center gap-2">
      <output>{t('gridOpened', { title })}</output>
      <Button disabled={!previous} focusableWhenDisabled onClick={previous}>
        {t('openedPrevious')}
      </Button>
      <Button disabled={!next} focusableWhenDisabled onClick={next}>
        {t('openedNext')}
      </Button>
      <Button onClick={close}>{t('close')}</Button>
    </Inline>
  )
}

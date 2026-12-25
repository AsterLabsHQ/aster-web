import { useMessages } from '@aster/i18n/work-items'

export function useCount() {
  const t = useMessages()
  return (count: number, capped: boolean) =>
    capped ? t('badgeOverflow', { count }) : t('badgeCount', { count })
}

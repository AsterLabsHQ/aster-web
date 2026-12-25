import { useMessages } from '@aster/i18n/work-items'

// Several names or values as one text.
export function useJoinValues() {
  const t = useMessages()
  return ([first = '', ...rest]: readonly string[]) =>
    rest.reduce(
      (all, next) => t('viewValues', { first: all, second: next }),
      first,
    )
}

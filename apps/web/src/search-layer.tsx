import { useMessages } from '@aster/i18n/web'
import { onSearchKeys, reload } from '@aster/platform/browser'
import { useToast, type FormDialogProps, type RailAction } from '@aster/ui'
import { useEffect, useEffectEvent, useState } from 'react'
import type { Surroundings } from './surroundings'

const bringSearch = async () => (await import('./search')).SearchPart

// The search over everything, from the rail or with the keys.
export function useSearchDialog() {
  const t = useMessages()
  // It stays there after the first time, so that it can close smoothly.
  const [state, setState] = useState<{
    open: boolean
    returnFocus: FormDialogProps['returnFocus']
  }>()
  const [page] = useState<NonNullable<FormDialogProps['returnFocus']>>({
    current: null,
  })
  function open(returnFocus?: FormDialogProps['returnFocus']) {
    setState((current) =>
      current?.open === true ? current : { open: true, returnFocus },
    )
  }
  const press = useEffectEvent(() => {
    open()
  })
  useEffect(() => onSearchKeys(press), [])
  const action: RailAction = {
    icon: 'Search',
    text: t('search'),
    keys: { text: t('searchKeys'), shortcut: 'Control+K Meta+K' },
    onPress: open,
  }
  return {
    action,
    page,
    dialog: {
      // Nothing is there before somebody opens it.
      used: state !== undefined,
      open: state?.open === true,
      returnFocus: state?.returnFocus,
      page,
      onClose: () => {
        setState((current) => current && { ...current, open: false })
      },
    },
  }
}

// Loads the search. If that fails, the page stays and the next try loads it again.
export function SearchLayer({
  places,
  api,
  dialog: { used, open, returnFocus, page, onClose },
}: Pick<Surroundings, 'places' | 'api'> & {
  dialog: ReturnType<typeof useSearchDialog>['dialog']
}) {
  const t = useMessages()
  const { show } = useToast()
  const [loaded, setLoaded] = useState<{
    SearchPart: Awaited<ReturnType<typeof bringSearch>>
  }>()
  const fail = useEffectEvent(() => {
    // Nobody asked for it yet.
    if (!open) return
    show({
      tone: 'destructive',
      title: t('searchFailed'),
      action: { label: t('reload'), onSelect: reload },
    })
    onClose()
  })
  const load = useEffectEvent(() => {
    if (loaded) return
    bringSearch().then(
      (SearchPart) => {
        setLoaded({ SearchPart })
      },
      () => {
        fail()
      },
    )
  })
  useEffect(() => {
    // It is there before somebody opens it.
    load()
  }, [])
  useEffect(() => {
    if (used && open) load()
  }, [used, open])
  return (
    loaded &&
    used && (
      <loaded.SearchPart
        places={places}
        api={api}
        open={open}
        returnFocus={returnFocus}
        page={page}
        onClose={onClose}
      />
    )
  )
}

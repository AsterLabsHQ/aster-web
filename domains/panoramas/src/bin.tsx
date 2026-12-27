import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/panoramas'
import type { Answer } from '@aster/platform'
import { useDeleted, type BinApi, type Deleted } from './data/bin'
import {
  ActionList,
  LoadMore,
  SearchSelect,
  useToast,
  type ActionRow,
} from '@aster/ui'
import { useState } from 'react'
import type { Space } from './data/api'
import { commands, type Context } from './context'
import { Loading } from './loading'
import { useChoices, useRefusal } from './texts'

type Props = Pick<Context, 'linkTo'> & { readonly api: BinApi }
type Note = { readonly pending?: string; readonly error?: string }
function InSpace({
  spaceId,
  api,
  linkTo,
}: Props & { readonly spaceId: string }) {
  const t = useMessages()
  const locale = useLocale()
  const explain = useRefusal()
  const { show } = useToast()
  const [notes, setNotes] = useState<ReadonlyMap<string, Note>>(new Map())
  const { pages, restore } = useDeleted(api, spaceId)
  if (pages.answer.state !== 'ready') return <Loading answer={pages.answer} />
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' })
  function recover(item: Deleted) {
    const { id } = item
    setNotes((all) => new Map(all).set(id, { pending: t('panoRestoring') }))
    restore(item, (result) => {
      if (typeof result === 'string') {
        setNotes((all) => new Map(all).set(id, { error: explain(result) }))
        return
      }
      show({
        tone: 'success',
        title: t('panoRestored', { name: result.name }),
        action: { label: t('createOpen'), onSelect: linkTo(id).onFollow },
      })
    })
  }
  const rows: ActionRow[] = pages.answer.value
    .flatMap((page) => page.items)
    .map((item) => ({
      id: item.id,
      name: item.name,
      icon: commands.mark,
      meta: t(item.visibility === 'private' ? 'panoPrivate' : 'panoShared'),
      detail: t('panoDeletedOn', {
        date: date.format(new Date(item.deletedAt)),
      }),
      actionLabel: t('panoRestore'),
      actionAriaLabel: t('panoRestoreNamed', { name: item.name }),
      onAction: () => {
        recover(item)
      },
      ...notes.get(item.id),
    }))
  return (
    <ActionList
      title={t('panoTitle')}
      label={t('panoTitle')}
      rows={rows}
      empty={t('panoBinEmpty')}
      footer={
        <LoadMore
          empty={rows.length === 0}
          more={pages.more}
          labels={{
            load: t('inboxMore'),
            failed: t('inboxMoreFailed'),
            all: t('inboxMoreAll'),
          }}
        />
      }
    />
  )
}

export function PanoramaBin({
  api,
  spaces,
  linkTo,
}: Props & { readonly spaces: Answer<readonly Space[]> }) {
  const t = useMessages()
  const labels = useChoices()
  const [selected, setSelected] = useState<string>()
  if (spaces.state !== 'ready') return <Loading answer={spaces} />
  const options = spaces.value.map((space) => ({
    id: space.id,
    kind: commands.option,
    label: space.name,
  }))
  const value =
    selected === undefined
      ? options.at(0)
      : options.find((one) => one.id === selected)
  if (options.length === 0) return null
  return (
    <div className="flex flex-col gap-2">
      <SearchSelect
        label={t('panoBinSpace')}
        labels={labels}
        items={options}
        placeholder={t('panoChooseSpace')}
        value={value ?? null}
        onValueChange={(next) => {
          if (next) setSelected(next.id)
        }}
      />
      {value && (
        <InSpace key={value.id} spaceId={value.id} api={api} linkTo={linkTo} />
      )}
    </div>
  )
}

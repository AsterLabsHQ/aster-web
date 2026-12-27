import { useMessages } from '@aster/i18n/space-settings'
import { useAnswer, useOnScreen, useRefreshOf } from '@aster/platform'
import {
  ActionList,
  Button,
  EmptyState,
  PageBody,
  Tag,
  useOpening,
  type ActionRow,
  type ActionRowMenuItem,
  type ButtonProps,
} from '@aster/ui'
import { useState, type ReactNode } from 'react'
import { spacesReading, type Space } from '../data/places'
import { SpaceGate } from '../pages'
import { PlacePage, ready } from '../place-page'
import type { Places } from '../places'
import type { Channel, SpaceChannelsApi } from './api'
import { channelsReading } from './data'
import { ChannelEditor } from './editor'
import { ChannelQuestion } from './question'
import { channelDetail, channelKind, channelState } from './texts'

type Opening =
  | { readonly kind: 'edit'; readonly id?: string }
  | { readonly kind: 'rotate' | 'delete'; readonly channel: Channel }
type Connect = (onLost: () => void) => SpaceChannelsApi

function Directory({
  places,
  space,
  mark,
  connect,
  onLost,
}: {
  places: Places
  space: Space
  mark: ReactNode
  connect: Connect
  onLost: () => void
}) {
  const t = useMessages()
  const [api] = useState(() => connect(onLost))
  const answer = useAnswer({
    ...channelsReading(api),
    select: (items) => items,
  })
  const { now, start } = useOpening<Opening>()
  const [create] = useState<NonNullable<ButtonProps['triggerRef']>>({
    current: null,
  })

  function row(channel: Channel): ActionRow {
    const { name, id } = channel
    const items: ActionRowMenuItem[] = [
      {
        label: t('channelEdit'),
        icon: 'Pencil',
        onSelect: (button) => {
          start({ kind: 'edit', id }, button)
        },
      },
    ]
    if (channel.kind === 'webhook')
      items.push({
        label: t('channelRotate'),
        icon: 'RefreshCw',
        onSelect: (button) => {
          start({ kind: 'rotate', channel }, button)
        },
      })
    items.push({
      label: t('channelDelete'),
      icon: 'Trash',
      tone: 'destructive',
      onSelect: (button) => {
        start({ kind: 'delete', channel }, button)
      },
    })
    return {
      id,
      name,
      meta: channelKind(t, channel.kind),
      detail: channelDetail(t, channel),
      tag: (
        <Tag hue={channel.enabled ? 'green' : 'gray'}>
          {channelState(t, channel)}
        </Tag>
      ),
      menu: { label: t('channelActions', { name }), items },
    }
  }

  function content(channels: readonly Channel[]) {
    const id = now?.value.kind === 'edit' ? now.value.id : now?.value.channel.id
    const hidden = id !== undefined && !channels.some((one) => one.id === id)
    const returnFocus = hidden ? create : now?.returnFocus
    return (
      <PageBody>
        <ActionList
          label={t('channelsList')}
          rows={channels.map(row)}
          empty={
            <EmptyState
              icon="Link"
              title={t('channelsEmpty')}
              description={t('channelsHint')}
            />
          }
        />
        {now &&
          (now.value.kind === 'edit' ? (
            <ChannelEditor
              key={now.number}
              api={api}
              id={now.value.id}
              open={now.open}
              onClose={now.onClose}
              onClosed={now.onClosed}
              returnFocus={returnFocus}
            />
          ) : (
            <ChannelQuestion
              key={now.number}
              api={api}
              channel={now.value.channel}
              kind={now.value.kind}
              open={now.open}
              onClose={now.onClose}
              onClosed={now.onClosed}
              returnFocus={returnFocus}
            />
          ))}
      </PageBody>
    )
  }

  return (
    <PlacePage
      places={places}
      title={t('channelsOf', { name: space.name })}
      kind={t('channelsList')}
      mark={mark}
      answer={answer}
      actions={
        answer.state === 'ready' && (
          <Button
            variant="primary"
            triggerRef={create}
            icon="Plus"
            onClick={() => {
              start({ kind: 'edit' }, create)
            }}
          >
            {t('channelNew')}
          </Button>
        )
      }
    >
      {content}
    </PlacePage>
  )
}

export function SpaceChannelsPage({
  places,
  spaceId,
  connect,
}: {
  readonly places: Places
  readonly spaceId: string
  readonly connect: Connect
}) {
  const t = useMessages()
  const [lost, setLost] = useState(false)
  const refresh = useRefreshOf()
  const present = useOnScreen()
  function lose() {
    if (!present()) return
    setLost(true)
    void refresh(spacesReading(places.api))
  }
  return (
    <SpaceGate places={places} spaceId={spaceId}>
      {(space, mark) =>
        space.role === 'admin' && !lost ? (
          <Directory
            key={space.id}
            places={places}
            space={space}
            mark={mark}
            connect={connect}
            onLost={lose}
          />
        ) : (
          <PlacePage
            places={places}
            title={t('channelsOf', { name: space.name })}
            kind={t('channelsList')}
            mark={mark}
            answer={ready(undefined)}
          >
            {() => (
              <EmptyState
                level={2}
                icon="Link"
                title={t('channelsAdminOnly')}
              />
            )}
          </PlacePage>
        )
      }
    </SpaceGate>
  )
}

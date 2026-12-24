import { useMessages } from '@aster/i18n'
import type { PlaceActions, Places, Space } from '@aster/spaces'
import { Button, type ButtonProps, type FormDialogProps } from '@aster/ui'
import { Suspense, useState, type ReactNode } from 'react'
import type { Api } from './composition'
import { part } from './part'

function spacePart() {
  return part(
    async () => (await import('./create-place')).NewSpaceDialog,
    () => {
      NewSpaceDialog = spacePart()
    },
  )
}
let NewSpaceDialog = spacePart()

function projectPart() {
  return part(
    async () => (await import('./create-place')).NewProjectDialog,
    () => {
      NewProjectDialog = projectPart()
    },
  )
}
let NewProjectDialog = projectPart()

type Press = Parameters<NonNullable<ButtonProps['onClick']>>[0]
type Opened = Pick<FormDialogProps, 'open' | 'returnFocus'> & {
  readonly onClose: () => void
  readonly onClosed: () => void
}

// A page offers the same thing in its header and where its list is empty.
function Offer({
  label,
  dialog,
  children,
}: {
  label: string
  dialog: (opened: Opened) => ReactNode
  children: (actions: PlaceActions) => ReactNode
}) {
  const [state, setState] =
    useState<Pick<FormDialogProps, 'open' | 'returnFocus'>>()
  function open({ currentTarget }: Press) {
    // Not every browser gives a button the focus when somebody clicks on it.
    setState({ open: true, returnFocus: { current: currentTarget } })
  }
  return (
    <>
      {children({
        header: (
          <Button icon="Plus" variant="primary" onClick={open}>
            {label}
          </Button>
        ),
        empty: { label, onClick: open },
      })}
      {state && (
        <Suspense fallback={null}>
          {dialog({
            ...state,
            onClose: () => {
              setState({ ...state, open: false })
            },
            // The next opening starts with an empty form.
            onClosed: () => {
              setState(undefined)
            },
          })}
        </Suspense>
      )}
    </>
  )
}

export function NewSpace({
  places: { links },
  api,
  children,
}: {
  places: Places
  api: Api
  children: (actions: PlaceActions) => ReactNode
}) {
  const t = useMessages()
  return (
    <Offer
      label={t('spaceNew')}
      dialog={({ open, returnFocus, onClose, onClosed }) => (
        <NewSpaceDialog
          api={api.spaces}
          open={open}
          returnFocus={returnFocus}
          onClose={onClose}
          onClosed={onClosed}
          onCreated={({ id }) => {
            links.space(id).onFollow()
          }}
        />
      )}
    >
      {children}
    </Offer>
  )
}

export function NewProject({
  places: { links },
  api,
  space,
  children,
}: {
  places: Places
  api: Api
  space: Space
  children: (actions: PlaceActions) => ReactNode
}) {
  const t = useMessages()
  return (
    <Offer
      label={t('projectNew')}
      dialog={({ open, returnFocus, onClose, onClosed }) => (
        <NewProjectDialog
          api={api.spaces}
          space={space}
          open={open}
          returnFocus={returnFocus}
          onClose={onClose}
          onClosed={onClosed}
          onCreated={({ id, spaceId }) => {
            links.project(spaceId, id).onFollow()
          }}
        />
      )}
    >
      {children}
    </Offer>
  )
}

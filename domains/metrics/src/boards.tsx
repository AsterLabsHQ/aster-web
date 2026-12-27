import { useMessages } from '@aster/i18n/metrics'
import {
  ActionList,
  Button,
  EmptyState,
  PageBody,
  PageHeader,
  Tag,
  useOpening,
  type NavTarget,
  type ButtonProps,
} from '@aster/ui'
import { ChartColumn } from '@aster/ui/icons'
import { useLayoutEffect, useState } from 'react'
import { useBoards } from './data/queries'
import { useCreateBoard } from './data/writes'
import { Waiting } from './failure'
import { NameDialog } from './name-dialog'
import type { PageProps } from './ports'

type Props = PageProps & { admin: boolean; linkTo: (id: string) => NavTarget }

export function BoardsPage({
  api,
  project,
  admin,
  onTitle,
  sidebarButton,
  linkTo,
}: Props) {
  const t = useMessages()
  const title = t('mbBoards', { project: project.name })
  useLayoutEffect(() => {
    onTitle(title)
  }, [onTitle, title])
  const answer = useBoards(api, project.id)
  const create = useCreateBoard(api, project.id)
  const [trigger] = useState<NonNullable<ButtonProps['triggerRef']>>({
    current: null,
  })
  const { now, start } = useOpening<null>()

  async function createAndOpen(name: string) {
    const saved = await create(name)
    if (saved === undefined || typeof saved === 'string') return saved
    linkTo(saved.id).onFollow()
    return true as const
  }

  return (
    <>
      <PageHeader
        title={title}
        sidebarButton={sidebarButton}
        mark={<ChartColumn />}
        actions={
          admin && (
            <Button
              triggerRef={trigger}
              onClick={() => {
                start(null, trigger)
              }}
            >
              {t('mbNew')}
            </Button>
          )
        }
      />
      {answer.state === 'ready' ? (
        <PageBody>
          <ActionList
            label={title}
            rows={answer.value
              .filter(
                (board) =>
                  board.projectId === project.id &&
                  board.spaceId === project.spaceId,
              )
              .map((board) => ({
                id: board.id,
                name: board.name,
                mark: <ChartColumn />,
                to: linkTo(board.id),
                tag:
                  board.accessMode === 'restricted' ? (
                    <Tag hue="gray">{t('mbRestricted')}</Tag>
                  ) : undefined,
              }))}
            empty={
              <EmptyState
                level={2}
                icon="ChartColumn"
                title={t('mbNoBoards')}
              />
            }
          />
        </PageBody>
      ) : (
        <Waiting
          retry={answer.state === 'failed' ? answer.onRetry : undefined}
        />
      )}
      {admin && now && (
        <NameDialog
          key={now.number}
          opening={now}
          title={t('mbNew')}
          description={project.name}
          submit={t('createSubmit')}
          save={createAndOpen}
        />
      )}
    </>
  )
}

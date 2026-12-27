import { useMessages } from '@aster/i18n/record-files'
import { Box, Button, ErrorMessage, Stack } from '@aster/ui'
import type { ImportMode, ImportPreview } from './api'
import { previewCount } from './model'
import { reason } from './text'
import type { State } from './use-import'

export function Download({ state }: { state: State }) {
  const t = useMessages()
  return (
    <Button icon="Download" disabled={state.pending} onClick={state.download}>
      {t('importDownload')}
    </Button>
  )
}

export function Check({
  state,
  preview,
  mode,
}: {
  state: State
  preview: ImportPreview
  mode: ImportMode
}) {
  const t = useMessages()
  return (
    <>
      <Stack className="gap-1">
        <Box>
          {t(mode === 'create' ? 'importCreatable' : 'importUpdatable', {
            count: previewCount(mode, preview),
          })}
        </Box>
        {mode === 'update' && (
          <Box>{t('importUnchanged', { count: preview.unchangedRows })}</Box>
        )}
        <Box>{t('importProblems', { count: preview.errorRows })}</Box>
      </Stack>
      {preview.columnErrors.map((column) => (
        <Stack key={column.index} className="gap-1">
          <Box>{column.rawHeader}</Box>
          <ErrorMessage>{t(reason(column.errorCode))}</ErrorMessage>
        </Stack>
      ))}
      {preview.rowErrors
        .slice(0, 10)
        .map(({ rowNumber, column, code }, index) => (
          <Stack key={index} className="gap-1">
            <Box>
              {column !== undefined
                ? t('importCell', { row: rowNumber, column })
                : t('importRow', { row: rowNumber })}
            </Box>
            <ErrorMessage>{t(reason(code))}</ErrorMessage>
          </Stack>
        ))}
      {preview.errorRows > 0 && <Download state={state} />}
    </>
  )
}

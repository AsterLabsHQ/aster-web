import { useMessages } from '@aster/i18n/record-files'
import {
  Button,
  Description,
  FileButton,
  FileDrop,
  FormGroup,
  Inline,
  RadioGroup,
  Select,
  Stack,
} from '@aster/ui'
import { formats } from '../export/text'
import { useFileWords } from '../files/words'
import type { ListCommandContext } from '../records/command-context'
import type { ImportMode } from './api'
import { reason } from './text'
import type { State } from './use-import'

export function FileStep({
  context,
  state,
}: {
  context: ListCommandContext
  state: State
}) {
  const { file, pending, act } = state
  const t = useMessages()
  const { size } = useFileWords()
  const modes: { value: ImportMode; label: string; description?: string }[] = []
  if (context.canCreate)
    modes.push({ value: 'create', label: t('importCreate') })
  if (context.canUpdate)
    modes.push({
      value: 'update',
      label: t('importUpdate'),
      description: t('importUpdateHint'),
    })
  return (
    <FileDrop
      label={t('importDrop')}
      onDrop={pending ? undefined : file.choose}
    >
      <Stack className="gap-4">
        <RadioGroup<ImportMode>
          label={t('importMode')}
          options={modes}
          value={file.mode}
          onValueChange={file.setMode}
          disabled={pending}
        />
        {file.mode === 'create' && (
          <Inline className="items-center gap-2">
            <Select
              label={t('exportFormat')}
              options={formats.map(({ value, label }) => ({
                value,
                label: t(label),
              }))}
              value={file.format}
              disabled={pending}
              onValueChange={(value) => {
                if (value === 'csv' || value === 'xlsx') file.setFormat(value)
              }}
            />
            <Button
              icon="Download"
              variant="ghost"
              disabled={pending}
              onClick={() => {
                act(file.template)
              }}
            >
              {t('importTemplate')}
            </Button>
          </Inline>
        )}
        <FormGroup
          label={t('importFile')}
          error={file.error !== undefined ? t(reason(file.error)) : undefined}
        >
          <Description>{t('importLimits')}</Description>
          <Inline className="items-center gap-2">
            <FileButton
              label={t('importChoose')}
              disabled={pending}
              onChoose={file.choose}
            />
            {file.file && (
              <>
                <Description>{file.file.name}</Description>
                <Description>{size(file.file.size)}</Description>
              </>
            )}
          </Inline>
        </FormGroup>
      </Stack>
    </FileDrop>
  )
}

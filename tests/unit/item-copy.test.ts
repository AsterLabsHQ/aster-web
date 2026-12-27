import { HttpError } from '@aster/transport'
import { expect, it, vi } from 'vitest'
import { creationTypes } from '../../apps/web/src/creation'
import { copyRefusal, typeRefusal } from '../../apps/web/src/server/records'
import {
  copyMessage,
  droppedFields,
} from '../../domains/work-items/src/copy/texts'
import { sendKey } from '../../packages/platform/src/send-key'

it('keeps the same key after a lost reply only for the same copy', () => {
  const newKey = vi
    .fn()
    .mockReturnValueOnce('first')
    .mockReturnValueOnce('second')
    .mockReturnValueOnce('third')
  const input = { title: 'A', includeSubtasks: false }
  const first = sendKey(undefined, input, newKey)
  const retry = sendKey(first, { ...input }, newKey)
  expect([first.key, retry.key]).toEqual(['first', 'first'])
  const renamed = sendKey(retry, { ...input, title: 'B' }, newKey)
  expect(renamed.key).toBe('second')
  expect(
    sendKey(renamed, { title: 'B', includeSubtasks: true }, newKey).key,
  ).toBe('third')
  expect(newKey).toHaveBeenCalledTimes(3)
})

it('names dropped fields only when the detail form supplies their names', () => {
  expect(
    droppedFields(
      ['other', 'effort', 'removed'],
      [{ id: 'effort', name: 'Effort' }],
    ),
  ).toEqual({ known: ['Effort'], unknown: 2 })
})

it('offers creation only for enabled types in visible modules to non-viewers', () => {
  const base = { isTask: false, fields: [], name: 'Type' }
  const workspace = {
    project: { id: 'p', spaceId: 's', name: 'Project' },
    relations: [],
    types: [
      { ...base, id: 'one' },
      { ...base, id: 'two', disabled: true },
      { ...base, id: 'three' },
      { ...base, id: 'four' },
    ],
    modules: ['one', 'two', 'three'].map((id) => ({
      id,
      typeId: id,
      name: id,
      hidden: id === 'three',
    })),
  }
  expect(
    creationTypes({ ...workspace, role: 'editor' }).map((type) => type.id),
  ).toEqual(['one'])
  expect(creationTypes({ ...workspace, role: 'viewer' })).toEqual([])
})

it('separates copy refusals, stale previews, stale items and blocked changes', () => {
  const error = (status: number, code: string) =>
    new HttpError(status, code, null)
  for (const [status, code, text] of [
    [400, 'copy_subtask_limit_exceeded', 'duplicateLimit'],
    [403, 'forbidden', 'duplicateForbidden'],
    [404, 'not_found', 'duplicateGone'],
    [400, 'invalid_input', 'duplicateInvalid'],
    [409, 'idempotency_conflict', 'duplicateConflict'],
  ] as const)
    expect(copyMessage(copyRefusal(error(status, code)))).toBe(text)
  expect(copyMessage(copyRefusal(new Error()))).toBe('duplicateFailed')
  expect(typeRefusal(error(409, 'stale_workflow_migration_preview'))).toBe(
    'stalePreview',
  )
  expect(typeRefusal(error(409, 'stale_revision'))).toBe('stale')
  expect(typeRefusal(error(409, 'record_type_change_has_plan'))).toEqual({
    issue: 'record_type_change_has_plan',
  })
})

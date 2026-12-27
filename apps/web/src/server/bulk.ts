import { HttpError, type Cancellation } from '@aster/transport'
import {
  connectBatchJobs,
  connectDirectBatches,
} from '@aster/transport/record-list'
import { connectLifecycle } from '@aster/transport/records'
import type { BulkApi } from '@aster/work-items'
import { settle, type Server } from './guard'
import { recordSet } from './record-list'

type Direct = ReturnType<typeof connectDirectBatches>
type Batch = Parameters<BulkApi['preview']>[1]
type Preview = Awaited<ReturnType<Direct[keyof Direct]['preview']>>
type Result = Awaited<ReturnType<Direct[keyof Direct]['apply']>>

function bind<Input>(
  projectId: string,
  operation: {
    preview: (
      projectId: string,
      input: Input,
      signal: Cancellation,
    ) => Promise<Preview>
    apply: (
      projectId: string,
      key: string,
      input: Input,
      hash: string,
    ) => Promise<Result>
  },
  input: Input,
) {
  return {
    preview: (signal: Cancellation) =>
      operation.preview(projectId, input, signal),
    apply: (key: string, hash: string) =>
      operation.apply(projectId, key, input, hash),
  }
}

// Only the lifecycle endpoints take the verb in the body.
function request(api: Direct, projectId: string, input: Batch) {
  switch (input.action) {
    case 'update': {
      const { action: _, items, ...changes } = input
      return bind(projectId, api.update, { ...changes, items: [...items] })
    }
    case 'status': {
      const { action: _, items, ...changes } = input
      return bind(projectId, api.transition, { ...changes, items: [...items] })
    }
    case 'node': {
      const { action: _, items, ...changes } = input
      return bind(projectId, api.node, { ...changes, items: [...items] })
    }
    case 'archive':
    case 'delete':
    case 'restore':
    case 'recover':
      return bind(projectId, api.lifecycle, {
        ...input,
        items: [...input.items],
      })
  }
}

function refusal(error: unknown) {
  if (error instanceof HttpError)
    return error.status >= 500 ? 'failed' : error.code
  return error instanceof Error &&
    (error.message === 'TRANSPORT_BODY' ||
      error.message === 'TRANSPORT_PRECONDITION')
    ? 'invalid'
    : 'failed'
}

type Job = Awaited<
  ReturnType<ReturnType<typeof connectBatchJobs>['getRecordBatch']>
>
function summary(value: Job) {
  const { errorMessage: _, handover: __, ...job } = value
  return job
}

export function openBulk({ token, guard }: Server): BulkApi {
  const direct = connectDirectBatches(token)
  const jobs = connectBatchJobs(token)
  const records = connectLifecycle(token)
  const settled = settle(guard, refusal)
  return {
    workflows: async (projectId, signal) => {
      const { configRevision, types } = await guard(
        records.getProjectRecordSchema(projectId, signal),
      )
      return {
        configRevision,
        types: types.map(({ id, name, workflows }) => ({
          id,
          name,
          workflows,
        })),
      }
    },
    select: (projectId, query, signal) =>
      settled(jobs.selectRecords(projectId, recordSet(query), signal)),
    preview: async (projectId, input, signal) => {
      const result = await settled(
        request(direct, projectId, input).preview(signal),
      )
      if (typeof result === 'string') return result
      if ('action' in result)
        return {
          ...result,
          items: result.items.map(({ id, allowed, code, willChange }) => ({
            id,
            allowed,
            ...(code !== undefined && { code }),
            willChange: willChange === true,
          })),
        }
      return {
        ...result,
        items: result.items.map((value) => {
          const { message: _, fieldErrors, ...item } = value
          return {
            ...item,
            ...(fieldErrors && {
              fieldErrors: fieldErrors.map((error) => {
                const { message: _, ...issue } = error
                return issue
              }),
            }),
          }
        }),
      }
    },
    apply: async (projectId, key, input, previewHash) => {
      const result = await settled(
        request(direct, projectId, input).apply(key, previewHash),
      )
      if (typeof result === 'string') return result
      return 'items' in result ? { items: result.items } : { accepted: true }
    },
    create: (projectId, input) =>
      settled(
        jobs
          .createRecordBatch(projectId, { ...input, items: [...input.items] })
          .then(summary),
      ),
    list: (projectId, signal) =>
      settled(
        jobs
          .listRecordBatches(projectId, signal)
          .then((entries) => entries.map(summary)),
      ),
    read: (projectId, id, signal) =>
      settled(jobs.getRecordBatch(projectId, id, signal).then(summary)),
    rejections: async (projectId, id, signal) => {
      const result = await settled(
        jobs.listRecordBatchRejections(projectId, id, signal),
      )
      return typeof result === 'string'
        ? result
        : result.map(({ id, code }) => ({ id, code }))
    },
    cancel: (projectId, id) =>
      settled(jobs.cancelRecordBatch(projectId, id).then(summary)),
  }
}

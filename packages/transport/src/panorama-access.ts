import * as z from 'zod/mini'
import { distinct, recordRevision } from './fields'
import { id, recordId, type Body, type Schemas } from './operations'

const revision = recordRevision
export const accessMode = z.enum(['space', 'restricted'])
const role = z.enum(['viewer', 'collaborator'])
const grants = z.array(z.strictObject({ memberId: id, role })).check(
  z.maxLength(200),
  z.refine((items) => distinct(items.map((item) => item.memberId))),
)
const groupGrants = z.array(z.strictObject({ groupId: id, role })).check(
  z.maxLength(200),
  z.refine((items) => distinct(items.map((item) => item.groupId))),
)
function withinLimit({
  grants,
  groupGrants,
}: Schemas['PanoramaViewAccessSettings']) {
  return grants.length + (groupGrants?.length ?? 0) <= 200
}
const policy = {
  mode: accessMode,
  grants,
  groupGrants: z.exactOptional(groupGrants),
}
export const changeAccess = z
  .strictObject({ ...policy, revision })
  .check(z.refine(withinLimit)) satisfies z.ZodMiniType<
  Body<'updatePanoramaViewAccess'>
>
export const access = z
  .strictObject({ ...policy, groupGrants, revision })
  .check(z.refine(withinLimit)) satisfies z.ZodMiniType<
  Required<Schemas['PanoramaViewAccessResponse']>
>

const records = z
  .array(z.strictObject({ projectId: id, recordId }))
  .check(z.maxLength(500))
function uniqueRecords(records: Schemas['PanoramaViewRecordRef'][]) {
  return distinct(
    records.map(({ projectId, recordId }) => projectId + ':' + recordId),
  )
}
export const membership = z
  .strictObject({
    revision,
    addRecords: z.exactOptional(records),
    removeRecords: z.exactOptional(records),
  })
  .check(
    z.refine(({ addRecords, removeRecords }) => {
      const all = [...(addRecords ?? []), ...(removeRecords ?? [])]
      return all.length > 0 && all.length <= 500 && uniqueRecords(all)
    }),
  ) satisfies z.ZodMiniType<Body<'updatePanoramaViewMembership'>>

export const initialAccess = z.strictObject(policy).check(z.refine(withinLimit))
export const seeds = records.check(z.refine(uniqueRecords))

import * as z from 'zod/mini'
import { distinct } from './fields'
import { id, type Schemas } from './operations'

type Reason = Schemas['TerminationReason']
const reason: z.ZodMiniType<
  Pick<Reason, 'id' | 'name'> & Partial<Pick<Reason, 'disabled'>>
> = z.strictObject({
  id,
  name: z.string().check(z.minLength(1), z.maxLength(120)),
  disabled: z.exactOptional(z.boolean()),
})
export const terminationReasons = z.exactOptional(
  z.array(reason).check(
    z.maxLength(30),
    z.refine((reasons) => distinct(reasons.map(({ id }) => id))),
  ),
)

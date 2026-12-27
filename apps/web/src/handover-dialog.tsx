import { HandoverDialog } from '@aster/spaces/members'
import { useState, type ComponentProps } from 'react'
import { openHandover } from './server/handover'
import { openMembers } from './server/members'
import { useFrame, type Surroundings } from './surroundings'

type Props = ComponentProps<typeof HandoverDialog>
type Context = Pick<Props, 'places' | 'api' | 'members' | 'inspect'>
type Submitted = NonNullable<Props['initial']>

// A notice can be opened from another page, outside the route's context.
function Results({
  context,
  job,
  finish,
}: {
  context: Context
  job: Submitted
  finish: () => void
}) {
  const [open, setOpen] = useState(true)
  return (
    <HandoverDialog
      places={context.places}
      api={context.api}
      members={context.members}
      inspect={context.inspect}
      open={open}
      onClose={() => {
        setOpen(false)
      }}
      onClosed={finish}
      returnFocus={undefined}
      initial={job}
      member={job.member}
      projectId={job.projectId}
    />
  )
}

function connect({ places, api, runBeside }: Surroundings): Context {
  const context: Context = {
    places,
    members: openMembers(api.server),
    api: openHandover(api.server, runBeside),
    inspect(job) {
      runBeside('handover-result/' + job.id, (finish) => (
        <Results context={context} job={job} finish={finish} />
      ))
    },
  }
  return context
}

export function Handover(props: Omit<Props, keyof Context | 'initial'>) {
  const frame = useFrame()
  const [context] = useState(() => connect(frame))
  return (
    <HandoverDialog
      places={context.places}
      api={context.api}
      members={context.members}
      inspect={context.inspect}
      member={props.member}
      projectId={props.projectId}
      open={props.open}
      onClose={props.onClose}
      onClosed={props.onClosed}
      returnFocus={props.returnFocus}
    />
  )
}

import { useAnswer, type CancellationSignal } from '@aster/platform'

// Each new choice stops observing its predecessor, including after a stale write.
export function usePreview<Input, Result>(
  name: readonly unknown[],
  input: Input | undefined,
  version: number,
  read: (input: Input, signal: CancellationSignal) => Promise<Result>,
) {
  const answer = useAnswer({
    kind: 'preview',
    name: [...name, input, version],
    staleTime: Infinity,
    read: async (signal) =>
      input === undefined ? null : { input, result: await read(input, signal) },
    select: (value) => value,
  })
  return { answer, current: answer.state === 'ready' ? answer.value : null }
}

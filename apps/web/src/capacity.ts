import { useRefreshOf } from '@aster/platform'

// Reading time and scheduling share capacity. A save can finish after leaving settings.
export function useRefreshCapacity() {
  const refresh = useRefreshOf()
  return () => {
    void refresh({ kind: 'window', name: ['workload'] })
    void refresh({ kind: 'window', name: ['my-time'] })
  }
}

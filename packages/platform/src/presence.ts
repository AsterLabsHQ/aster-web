// Remembers whether something is there right now.
export function createPresence() {
  let present = false
  return {
    enter: () => {
      present = true
      return () => {
        present = false
      }
    },
    isPresent: () => present,
  }
}

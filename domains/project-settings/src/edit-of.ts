type Part = { readonly id: string }

// What a dialog saves: it puts what the person can change there into the newest version of
// the part, and takes everything else from that. Without a part, it makes a new one. When
// somebody else removed the part meanwhile, there is nothing to save.
export function editOf<Whole, Item extends Part>(
  part: Part | undefined,
  itemsIn: (now: Whole) => readonly Item[],
  put: (now: Whole, item: Item | undefined) => Whole | undefined,
) {
  return (now: Whole) => {
    const item = part && itemsIn(now).find(({ id }) => id === part.id)
    return part && !item ? undefined : put(now, item)
  }
}

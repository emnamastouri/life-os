/** Place overlapping blocks side by side in a day column. */
export interface Slot<T> {
  item: T;
  start: number;
  end: number;
  column: number;
  columns: number;
}

export function placeSideBySide<T>(items: { item: T; start: number; end: number }[]): Slot<T>[] {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const result: Slot<T>[] = [];
  let group: Slot<T>[] = [];
  let groupEnd = -1;

  const closeGroup = (): void => {
    const columns = Math.max(0, ...group.map((slot) => slot.column + 1));
    for (const slot of group) slot.columns = columns;
    result.push(...group);
    group = [];
  };

  for (const { item, start, end } of sorted) {
    if (start >= groupEnd) closeGroup();
    const taken = new Set(group.filter((slot) => slot.end > start).map((slot) => slot.column));
    let column = 0;
    while (taken.has(column)) column++;
    group.push({ item, start, end, column, columns: 1 });
    groupEnd = Math.max(groupEnd, end);
  }
  closeGroup();
  return result;
}

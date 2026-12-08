// Layout depends on the current window, not the physical device (Split View).
export const pagePadding = 24;
export const gridGap = 16;
export function pageMaxWidth(windowWidth: number): number {
  return windowWidth >= 700 ? 1440 : 640;
}
export function gridColumns(availableWidth: number, minimumCardWidth: number): 1 | 2 {
  return availableWidth >= minimumCardWidth * 2 + gridGap ? 2 : 1;
}
export function gridItemWidth(availableWidth: number, minimumCardWidth: number): number {
  return (availableWidth - (gridColumns(availableWidth, minimumCardWidth) - 1) * gridGap) /
    gridColumns(availableWidth, minimumCardWidth);
}

// Room links need real row cells: sizing only the Pressable inside a Link
// leaves the flex-wrapped Link itself free to shrink into many narrow columns.
export function roomColumns(windowWidth: number): 1 | 2 {
  const available = Math.max(0, Math.min(windowWidth, pageMaxWidth(windowWidth)) - 2 * pagePadding);
  return gridColumns(available, 330);
}

export function roomRows<T>(items: readonly T[], columns: 1 | 2): T[][] {
  const rows: T[][] = [];
  for (let index = 0; index < items.length; index += columns) rows.push(items.slice(index, index + columns));
  return rows;
}

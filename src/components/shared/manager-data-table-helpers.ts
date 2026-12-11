const interactiveSelectors = [
  "a",
  "button",
  "input",
  "select",
  "textarea",
  "[role='button']",
  "[role='link']",
  "[role='menuitem']",
  "[role='checkbox']",
  "[role='radio']",
  "[data-no-row-click]",
].join(", ");

/**
 * Ignore interactive controls, portaled content, and background rows disabled
 * by a modal so editing a row never triggers row-level navigation.
 *
 * @example
 *   shouldIgnoreRowClick(event.target, event.currentTarget)
 */
export function shouldIgnoreRowClick(
  target: EventTarget | null,
  currentTarget: EventTarget | null,
): boolean {
  if (!(target instanceof Element)) {
    return false;
  }

  // Block background clicks while a modal is open as well as React portal
  // events, which bubble through the component tree outside the row's DOM.
  if (
    currentTarget instanceof Element &&
    (currentTarget.closest('[aria-hidden="true"], [inert]') ||
      !currentTarget.contains(target))
  ) {
    return true;
  }

  const interactiveAncestor = target.closest(interactiveSelectors);

  return Boolean(interactiveAncestor && interactiveAncestor !== currentTarget);
}

export type SelectAllCheckedState = boolean | "indeterminate";

export function getSelectAllCheckedState(
  visibleRowIds: readonly string[],
  selectedIds: ReadonlySet<string>,
): SelectAllCheckedState {
  if (visibleRowIds.length === 0) return false;
  let selectedCount = 0;
  for (const rowId of visibleRowIds) {
    if (selectedIds.has(rowId)) selectedCount += 1;
  }
  if (selectedCount === 0) return false;
  if (selectedCount === visibleRowIds.length) return true;
  return "indeterminate";
}

export function setRowsSelected(
  selectedRowIds: readonly string[],
  rowIds: readonly string[],
  checked: boolean,
): string[] {
  if (checked) {
    const selected = new Set(selectedRowIds);
    return [...selectedRowIds, ...rowIds.filter((id) => !selected.has(id))];
  }
  const toRemove = new Set(rowIds);
  return selectedRowIds.filter((id) => !toRemove.has(id));
}

/**
 * Ids from `anchorRowId` through `targetRowId` (inclusive) in `visibleRowIds`,
 * or `[targetRowId]` when there is no visible anchor to span from.
 *
 * @example
 * getSelectionRangeIds(["a", "b", "c", "d"], "a", "c"); // ["a", "b", "c"]
 */
export function getSelectionRangeIds(
  visibleRowIds: readonly string[],
  anchorRowId: string | null,
  targetRowId: string,
): string[] {
  if (!anchorRowId) return [targetRowId];
  const anchorIndex = visibleRowIds.indexOf(anchorRowId);
  const targetIndex = visibleRowIds.indexOf(targetRowId);
  if (anchorIndex === -1 || targetIndex === -1) return [targetRowId];
  const start = Math.min(anchorIndex, targetIndex);
  const end = Math.max(anchorIndex, targetIndex);
  return visibleRowIds.slice(start, end + 1);
}

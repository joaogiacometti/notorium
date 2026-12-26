"use client";

import { CheckIcon, ClockIcon } from "@phosphor-icons/react/ssr";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";

interface StudyLaterMenuItemProps {
  marked: boolean;
  onSelect: () => void;
}

/**
 * The one Study later toggle shared by the review, manage, and detail menus.
 * A checkable item with a fixed label keeps the menu narrow; the trailing
 * check carries the marked state.
 */
export function StudyLaterMenuItem({
  marked,
  onSelect,
}: Readonly<StudyLaterMenuItemProps>) {
  return (
    <DropdownMenuItem
      role="menuitemcheckbox"
      aria-checked={marked}
      onClick={onSelect}
    >
      <ClockIcon aria-hidden />
      Study later
      {marked ? (
        <CheckIcon aria-hidden weight="bold" className="ml-auto size-4" />
      ) : null}
    </DropdownMenuItem>
  );
}

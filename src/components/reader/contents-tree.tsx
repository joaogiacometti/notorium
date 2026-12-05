"use client";

import { ChevronRight } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { AsyncButtonContent } from "@/components/shared/async-button-content";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** One table of contents entry; `target` is whatever the reader navigates to. */
export interface ContentsEntry<Target> {
  title: string;
  /** Null for a heading that only groups its sections. */
  target: Target | null;
  items: ContentsEntry<Target>[];
  /** Whether its sections start out shown. */
  expanded: boolean;
}

/**
 * The card a reader's table of contents sits in.
 *
 * @example
 * <ContentsPanel id="epub-table-of-contents"><ContentsTree … /></ContentsPanel>
 */
export function ContentsPanel({
  id,
  children,
}: Readonly<{ id: string; children: ReactNode }>) {
  return (
    <Card id={id} className="min-h-0 w-full gap-2 overflow-auto p-3">
      <h2 className="text-sm font-medium">Table of contents</h2>
      {children}
    </Card>
  );
}

interface ContentsTreeProps<Target> {
  items: ContentsEntry<Target>[];
  /** Busy while a selected entry is still opening; entries are disabled. */
  pendingTarget: Target | null;
  /** The entry being read, marked for screen readers and by weight. */
  currentTarget?: Target | null;
  onSelect: (target: Target) => void;
}

/**
 * A collapsible table of contents tree shared by the readers.
 *
 * @example
 * <ContentsTree items={entries} pendingTarget={null} onSelect={goTo} />
 */
export function ContentsTree<Target>({
  items,
  pendingTarget,
  currentTarget = null,
  onSelect,
}: Readonly<ContentsTreeProps<Target>>) {
  return (
    <nav
      aria-label="Table of contents"
      aria-busy={pendingTarget !== null}
      className="min-h-0 flex-1 overflow-auto"
    >
      <ContentsList
        items={items}
        nested={items.some((item) => item.items.length > 0)}
        pendingTarget={pendingTarget}
        currentTarget={currentTarget}
        onSelect={onSelect}
      />
    </nav>
  );
}

interface ContentsListProps<Target> {
  items: ContentsEntry<Target>[];
  /** The tree has sections somewhere, so every row keeps a toggle slot. */
  nested: boolean;
  pendingTarget: Target | null;
  currentTarget: Target | null;
  onSelect: (target: Target) => void;
}

function ContentsList<Target>({
  items,
  ...rest
}: Readonly<ContentsListProps<Target>>) {
  return (
    <ul className="space-y-1">
      {items.map((item, index) => (
        <ContentsRow
          // biome-ignore lint/suspicious/noArrayIndexKey: contents order is immutable; indices disambiguate repeated titles and targets
          key={`${index}-${item.title}`}
          item={item}
          {...rest}
        />
      ))}
    </ul>
  );
}

interface ContentsRowProps<Target>
  extends Omit<ContentsListProps<Target>, "items"> {
  item: ContentsEntry<Target>;
}

function ContentsRow<Target>({
  item,
  nested,
  pendingTarget,
  currentTarget,
  onSelect,
}: Readonly<ContentsRowProps<Target>>) {
  const navigating = pendingTarget !== null;
  const [expanded, setExpanded] = useState(item.expanded);
  const sectionsId = useId();
  const hasSections = item.items.length > 0;
  const { target } = item;
  const current = target !== null && target === currentTarget;
  return (
    <li>
      <div className="flex min-w-0 items-start gap-1">
        {hasSections && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`${expanded ? "Collapse" : "Expand"} ${item.title} sections`}
            aria-expanded={expanded}
            aria-controls={sectionsId}
            onClick={() => setExpanded((open) => !open)}
          >
            <ChevronRight className={cn("size-4", expanded && "rotate-90")} />
          </Button>
        )}
        {nested && !hasSections && (
          <span aria-hidden className="size-8 shrink-0" />
        )}
        {target !== null ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-current={current ? "location" : undefined}
            className={cn(
              "h-auto min-h-8 min-w-0 flex-1 justify-start whitespace-normal text-left",
              current && "font-semibold",
            )}
            disabled={navigating}
            onClick={() => onSelect(target)}
          >
            <span className="min-w-0 wrap-anywhere">
              <AsyncButtonContent
                pending={pendingTarget === target}
                idleLabel={item.title}
                pendingLabel="Opening section…"
              />
            </span>
          </Button>
        ) : (
          <span className="min-w-0 flex-1 wrap-anywhere px-3 py-1 text-sm text-muted-foreground">
            {item.title}
          </span>
        )}
      </div>
      {hasSections && (
        <div id={sectionsId} hidden={!expanded} className="pl-4">
          <ContentsList
            items={item.items}
            nested={nested}
            pendingTarget={pendingTarget}
            currentTarget={currentTarget}
            onSelect={onSelect}
          />
        </div>
      )}
    </li>
  );
}

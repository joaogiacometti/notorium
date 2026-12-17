"use client";

import { ChevronRight } from "lucide-react";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
} from "react";
import {
  chromeInsetPadding,
  type ReaderChrome,
} from "@/components/reader/reader-chrome";
import { OPEN_OVERLAY_SELECTOR } from "@/components/reader/reading-chrome-gestures";
import {
  PHONE_QUERY,
  useMediaQuery,
} from "@/components/reader/use-media-query";
import { AsyncButtonContent } from "@/components/shared/async-button-content";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { closestFromTarget } from "@/lib/shortcuts/event-target";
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

const LABEL =
  "text-xs font-medium uppercase tracking-wide text-muted-foreground";

const OVERLAY_SELECTOR = `${OPEN_OVERLAY_SELECTOR}, [role='dialog']`;

const DismissContents = createContext<() => void>(() => {});

/**
 * Closes the contents once a reader has gone to one of its entries, where
 * they cover the text (phones); beside the text they stay open.
 *
 * @example const dismiss = useDismissContents(); onNavigate(page); dismiss();
 */
export function useDismissContents(): () => void {
  return useContext(DismissContents);
}

interface ContentsPanelProps {
  id: string;
  /** The book or document, named at the top on phones. */
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  chrome: ReaderChrome;
  children: ReactNode;
}

/**
 * A reader's table of contents: a sheet over the text on phones, a column
 * beside it on wider screens. Either closes on a press outside it or Esc,
 * and its body mounts only while open.
 *
 * @example
 * <ContentsPanel id="epub-table-of-contents" title={title} open={open} onOpenChange={setOpen} chrome={chrome}><ContentsTree … /></ContentsPanel>
 */
export function ContentsPanel({
  id,
  title,
  open,
  onOpenChange,
  chrome,
  children,
}: Readonly<ContentsPanelProps>) {
  const phone = useMediaQuery(PHONE_QUERY);
  if (!phone) {
    return open ? (
      <ContentsColumn
        id={id}
        onClose={() => onOpenChange(false)}
        chrome={chrome}
      >
        {children}
      </ContentsColumn>
    ) : null;
  }
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        id={id}
        side="left"
        aria-describedby={undefined}
        className="w-80 gap-4 px-2 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        <div className="space-y-1 pr-10 pl-3">
          <SheetTitle className={LABEL}>Contents</SheetTitle>
          <p className="text-base font-semibold tracking-tight wrap-anywhere">
            {title}
          </p>
        </div>
        <DismissContents value={() => onOpenChange(false)}>
          {children}
        </DismissContents>
      </SheetContent>
    </Sheet>
  );
}

function ContentsColumn({
  id,
  onClose,
  chrome,
  children,
}: Readonly<{
  id: string;
  onClose: () => void;
  chrome: ReaderChrome;
  children: ReactNode;
}>) {
  const columnRef = useRef<HTMLElement>(null);
  const close = useEffectEvent(onClose);

  useEffect(() => {
    function pressed(event: PointerEvent) {
      const target = event.target;
      if (target instanceof Node && columnRef.current?.contains(target)) return;
      // The toggle closes it itself; closing here would reopen it.
      if (closestFromTarget(target, `[aria-controls="${id}"]`)) return;
      // Menus and dialogs opened from the column count as inside it.
      if (closestFromTarget(target, OVERLAY_SELECTOR)) return;
      close();
    }
    function keyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // Taken on the body, on its way to the document, so it closes the
      // contents instead of leaving zen mode, which listens there. Menus open
      // over the column take it first, while it travels down.
      event.preventDefault();
      close();
    }
    const { body } = document;
    document.addEventListener("pointerdown", pressed);
    body.addEventListener("keydown", keyDown);
    return () => {
      document.removeEventListener("pointerdown", pressed);
      body.removeEventListener("keydown", keyDown);
    };
  }, [id]);

  return (
    <aside
      ref={columnRef}
      id={id}
      aria-label="Table of contents"
      className="flex min-h-0 w-64 max-w-1/2 shrink-0 flex-col gap-3"
      style={chromeInsetPadding(chrome)}
    >
      <h2 className={cn(LABEL, "px-3 pt-2")}>Contents</h2>
      {children}
    </aside>
  );
}

/**
 * A short note in place of the contents (loading, empty, failed), with an
 * optional action beside it.
 * @example <ContentsNote role="alert" action={retryButton}>Couldn't load the table of contents.</ContentsNote>
 */
export function ContentsNote({
  role,
  action,
  children,
}: Readonly<{
  role?: "status" | "alert";
  action?: ReactNode;
  children: ReactNode;
}>) {
  return (
    <div className="flex flex-wrap items-center gap-2 px-3 text-sm text-muted-foreground">
      <p role={role}>{children}</p>
      {action}
    </div>
  );
}

interface ContentsTreeProps<Target> {
  items: ContentsEntry<Target>[];
  /** Busy while a selected entry is still opening; entries are disabled. */
  pendingTarget: Target | null;
  /** The entry being read: marked, and scrolled into view. */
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
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (navRef.current && currentTarget !== null) revealCurrent(navRef.current);
  }, [currentTarget]);

  return (
    <nav
      ref={navRef}
      aria-label="Table of contents"
      aria-busy={pendingTarget !== null}
      className="relative min-h-0 flex-1 overflow-auto"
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

// Centers the current entry when it is out of view, leaving it be otherwise
// so the list doesn't jump while the reader browses it.
function revealCurrent(list: HTMLElement) {
  const row = list.querySelector<HTMLElement>('[aria-current="location"]');
  if (!row) return;
  const top = row.offsetTop;
  const bottom = top + row.offsetHeight;
  if (top >= list.scrollTop && bottom <= list.scrollTop + list.clientHeight)
    return;
  list.scrollTop = top - (list.clientHeight - row.offsetHeight) / 2;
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
    <ul className="space-y-0.5">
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
      <div className="flex min-w-0 items-start gap-0.5">
        {hasSections && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="text-muted-foreground hover:bg-muted/50 dark:hover:bg-muted/50"
            aria-label={`${expanded ? "Collapse" : "Expand"} ${item.title} sections`}
            aria-expanded={expanded}
            aria-controls={sectionsId}
            onClick={() => setExpanded((open) => !open)}
          >
            <ChevronRight
              className={cn(
                "size-4 transition-transform motion-reduce:transition-none",
                expanded && "rotate-90",
              )}
            />
          </Button>
        )}
        {nested && !hasSections && (
          <span aria-hidden className="size-9 shrink-0" />
        )}
        {target !== null ? (
          <Button
            type="button"
            variant="ghost"
            aria-current={current ? "location" : undefined}
            className={cn(
              "relative h-auto min-h-9 min-w-0 flex-1 justify-start py-2 text-left font-normal whitespace-normal",
              current
                ? "bg-muted font-medium text-foreground hover:bg-muted dark:hover:bg-muted"
                : "text-muted-foreground hover:bg-muted/50 hover:text-foreground dark:hover:bg-muted/50",
            )}
            disabled={navigating}
            aria-busy={pendingTarget === target || undefined}
            onClick={() => onSelect(target)}
          >
            {current && (
              <span
                aria-hidden
                className="absolute inset-y-2 left-0 w-0.5 bg-primary"
              />
            )}
            <span className="inline-flex min-w-0 items-center gap-2 wrap-anywhere">
              <AsyncButtonContent
                pending={pendingTarget === target}
                idleLabel={item.title}
              />
            </span>
          </Button>
        ) : (
          <span className="min-w-0 flex-1 px-4 py-2 text-sm wrap-anywhere text-muted-foreground">
            {item.title}
          </span>
        )}
      </div>
      {hasSections && (
        <div id={sectionsId} hidden={!expanded} className="pl-3">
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

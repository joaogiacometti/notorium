"use client";

import { useQuery } from "@tanstack/react-query";
import type { SuggestionMount, SuggestionProps } from "@tiptap/suggestion";
import {
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { libraryKeys } from "@/lib/client-cache/queries";
import { LIMITS } from "@/lib/config/limits";
import type {
  NoteLinkChoice,
  NoteLinkSuggestionRender,
} from "@/lib/editor/tiptap-note-link-suggestion";
import { useDebouncedValue } from "@/lib/react/use-debounced-value";
import { fetchSearchData } from "@/lib/read-api/search";
import { cn } from "@/lib/utils";

export interface NoteLinkPickerSession {
  query: string;
  mount: SuggestionMount;
  choose: (choice: NoteLinkChoice) => void;
  editorElement: HTMLElement | null;
}

type PickerKeyHandler = (event: KeyboardEvent) => boolean;

/**
 * Connects the `[[` suggestion lifecycle to React state. The returned `render`
 * is captured once by the editor, so it only touches stable state setters and refs.
 */
export function useNoteLinkPicker() {
  const [session, setSession] = useState<NoteLinkPickerSession | null>(null);
  const keyHandlerRef = useRef<PickerKeyHandler | null>(null);

  const render: NoteLinkSuggestionRender = () => {
    const toSession = (
      props: SuggestionProps<NoteLinkChoice, NoteLinkChoice>,
      mount: SuggestionMount = props.mount,
    ): NoteLinkPickerSession => ({
      query: props.query,
      mount,
      choose: props.command,
      editorElement: props.editor.view.dom,
    });

    return {
      onStart: (props) => setSession(toSession(props)),
      onUpdate: (props) =>
        setSession((current) =>
          // Keep the initial mount handle so typing doesn't tear down
          // autoUpdate or hide the menu on every keystroke.
          toSession(props, current?.mount ?? props.mount),
        ),
      onKeyDown: ({ event }) => keyHandlerRef.current?.(event) ?? false,
      onExit: () => setSession(null),
    };
  };

  return { render, session, keyHandlerRef, dismiss: () => setSession(null) };
}

interface NoteLinkPickerProps {
  session: NoteLinkPickerSession;
  /** The note being edited, which shouldn't offer a link to itself. */
  currentNoteId: string;
  keyHandlerRef: RefObject<PickerKeyHandler | null>;
  onDismiss: () => void;
}

export function NoteLinkPicker({
  session,
  currentNoteId,
  keyHandlerRef,
  onDismiss,
}: Readonly<NoteLinkPickerProps>) {
  const listboxId = useId();
  const menuRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef(new Map<string, HTMLButtonElement>());
  const typedQuery = session.query.trim();
  const debouncedQuery = useDebouncedValue(typedQuery, 200);
  const canSearch = debouncedQuery.length >= LIMITS.searchQueryMin;
  const search = useQuery({
    queryKey: [...libraryKeys.search, "note-links", debouncedQuery],
    queryFn: () => fetchSearchData(debouncedQuery),
    enabled: canSearch,
    placeholderData: (previousData) => previousData,
  });
  const notes = canSearch
    ? (search.data?.notes ?? []).filter((note) => note.id !== currentNoteId)
    : [];
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const selectedIndex = selectedNoteId
    ? notes.findIndex((note) => note.id === selectedNoteId)
    : -1;
  const active = Math.max(selectedIndex, 0);
  const activeNoteId = notes[active]?.id ?? null;
  const optionId = (noteId: string) => `${listboxId}-option-${noteId}`;
  const activeOptionId = activeNoteId ? optionId(activeNoteId) : null;

  function choose(note: { id: string; title: string }) {
    session.choose({ noteId: note.id, label: note.title });
  }

  useLayoutEffect(() => {
    const element = menuRef.current;
    if (!element) return;
    return session.mount(element);
  }, [session.mount]);

  useEffect(() => {
    const editorElement = session.editorElement;
    if (!editorElement) return;
    editorElement.setAttribute("aria-controls", listboxId);
    return () => {
      editorElement.removeAttribute("aria-controls");
      editorElement.removeAttribute("aria-activedescendant");
    };
  }, [session.editorElement, listboxId]);

  useEffect(() => {
    const editorElement = session.editorElement;
    if (!editorElement) return;
    if (activeOptionId) {
      editorElement.setAttribute("aria-activedescendant", activeOptionId);
    } else {
      editorElement.removeAttribute("aria-activedescendant");
    }
  }, [session.editorElement, activeOptionId]);

  useEffect(() => {
    if (!activeNoteId) return;
    optionRefs.current
      .get(activeNoteId)
      ?.scrollIntoView?.({ block: "nearest" });
  }, [activeNoteId]);

  useEffect(() => {
    keyHandlerRef.current = (event) => {
      if (event.key === "Escape") {
        onDismiss();
        return true;
      }
      if (notes.length === 0) return false;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const step = event.key === "ArrowDown" ? 1 : -1;
        setSelectedNoteId(
          notes[(active + step + notes.length) % notes.length].id,
        );
        return true;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        choose(notes[active]);
        return true;
      }
      return false;
    };
    return () => {
      keyHandlerRef.current = null;
    };
  });

  return createPortal(
    <div
      ref={menuRef}
      id={listboxId}
      role="listbox"
      aria-label="Link to note"
      className="fixed top-0 left-0 z-overlay max-h-80 w-72 max-w-[calc(100vw-1rem)] scroll-py-1 overflow-x-hidden overflow-y-auto rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md"
    >
      {notes.length > 0 ? (
        notes.map((note, index) => (
          <button
            key={note.id}
            id={optionId(note.id)}
            ref={(node) => {
              if (node) optionRefs.current.set(note.id, node);
              else optionRefs.current.delete(note.id);
            }}
            type="button"
            role="option"
            aria-selected={index === active}
            className={cn(
              "flex w-full min-w-0 flex-col gap-1 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted/50",
              index === active && "bg-muted",
            )}
            // Keep editor focus, which owns the text being replaced.
            onMouseDown={(event) => {
              event.preventDefault();
              choose(note);
            }}
          >
            <span className="w-full truncate">{note.title}</span>
            <span className="w-full truncate text-xs text-muted-foreground">
              {note.folderName}
            </span>
          </button>
        ))
      ) : typedQuery.length >= LIMITS.searchQueryMin &&
        !search.isError &&
        search.isFetching ? (
        <div role="status" className="space-y-1 px-2 py-1.5">
          <span className="sr-only">Searching notes</span>
          <div className="space-y-1.5 py-1">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-3 w-20" />
          </div>
          <div className="space-y-1.5 py-1">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-3 w-16" />
          </div>
        </div>
      ) : (
        <p className="px-2 py-1.5 text-xs text-muted-foreground">
          {getPickerStatus(typedQuery, search.isError)}
        </p>
      )}
    </div>,
    document.body,
  );
}

function getPickerStatus(query: string, failed: boolean): string {
  if (query.length < LIMITS.searchQueryMin) return "Type to find a note";
  if (failed) return "Couldn't search notes. Keep typing to try again.";
  return "No matching notes";
}

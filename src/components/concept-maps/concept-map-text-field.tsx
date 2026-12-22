"use client";

import { useEffect, useRef } from "react";

interface ConceptMapTextFieldProps {
  value: string;
  label: string;
  placeholder: string;
  maxLength: number;
  onCommit: (text: string, finishedByKey: boolean) => void;
}

/**
 * Types a concept's or link's text in place on the map. Enter or leaving the
 * field keeps the text; Esc goes back to what it was.
 *
 * @example
 * <ConceptMapTextField value="" label="Concept" placeholder="Idea" maxLength={200} onCommit={commit} />
 */
export function ConceptMapTextField({
  value,
  label,
  placeholder,
  maxLength,
  onCommit,
}: Readonly<ConceptMapTextFieldProps>) {
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    // Scrolling to the field would shift the canvas under its own viewport.
    field.current?.focus({ preventScroll: true });
    field.current?.select();
  }, []);

  return (
    <textarea
      ref={field}
      rows={1}
      defaultValue={value}
      aria-label={label}
      placeholder={placeholder}
      maxLength={maxLength}
      className="nodrag nopan nowheel field-sizing-content block w-full min-w-16 resize-none bg-transparent text-center text-base outline-none placeholder:text-muted-foreground md:text-sm"
      onBlur={(event) => onCommit(event.currentTarget.value, false)}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key !== "Enter" && event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        onCommit(
          event.key === "Enter" ? event.currentTarget.value : value,
          true,
        );
      }}
    />
  );
}

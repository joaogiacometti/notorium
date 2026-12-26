"use client";

import { CheckIcon, CopyIcon } from "@phosphor-icons/react/ssr";
import { ReactRenderer } from "@tiptap/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverPortal,
  PopoverTrigger,
} from "@/components/ui/popover";
import { PickerChevron } from "@/components/ui/select";
import type {
  CodeBlockHeaderProps,
  RenderCodeBlockHeader,
} from "@/lib/editor/code-block-frame";
import {
  codeLanguageLabel,
  PLAIN_TEXT_LANGUAGE,
  searchCodeLanguages,
} from "@/lib/editor/code-languages";
import { cn } from "@/lib/utils";

const COPIED_FEEDBACK_MS = 1500;

/**
 * Draws code block headers with React, for documents shown on screen.
 *
 * @example buildDocumentExtensions({ codeBlockHeader: renderCodeBlockHeader })
 */
export const renderCodeBlockHeader: RenderCodeBlockHeader = (editor, props) => {
  const renderer = new ReactRenderer(CodeBlockHeader, {
    editor,
    props,
    className: "code-block-header",
  });
  return {
    element: renderer.element,
    update: (next) => renderer.updateProps(next),
    destroy: () => renderer.destroy(),
  };
};

/**
 * The row above a block's code: its language, and controls that show while the
 * cursor is in the block. Reading has no cursor, so copying is always offered.
 */
function CodeBlockHeader({
  language: savedLanguage,
  editable,
  active,
  picking,
  getCode,
  onPickingChange,
  onSelectLanguage,
}: Readonly<CodeBlockHeaderProps>) {
  const language = savedLanguage || PLAIN_TEXT_LANGUAGE;
  const label = codeLanguageLabel(language);
  // Readers gain nothing from "Plain text" above prose or output.
  const showLabel = editable || language !== PLAIN_TEXT_LANGUAGE;
  return (
    <>
      {active ? (
        <LanguagePicker
          language={language}
          label={label}
          open={picking}
          onOpenChange={onPickingChange}
          onSelect={onSelectLanguage}
        />
      ) : (
        <span className="truncate">{showLabel ? label : null}</span>
      )}
      {active || !editable ? <CopyCodeButton getCode={getCode} /> : null}
    </>
  );
}

interface LanguagePickerProps {
  language: string;
  label: string;
  open: boolean;
  onOpenChange: CodeBlockHeaderProps["onPickingChange"];
  onSelect: (id: string) => void;
}

function LanguagePicker({
  language,
  label,
  open,
  onOpenChange,
  onSelect,
}: Readonly<LanguagePickerProps>) {
  const pressedOutsideRef = useRef(false);

  function handleOpenChange(next: boolean) {
    // Pressing elsewhere already chose where focus goes.
    onOpenChange(next, !next && !pressedOutsideRef.current);
    pressedOutsideRef.current = false;
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          aria-label={`Code language: ${label}`}
          // Offsets its padding, so the name stays put when controls appear.
          className="-ml-1.5 min-w-0 px-1.5 font-medium hover:bg-foreground/10 dark:hover:bg-foreground/10"
        >
          <span className="truncate">{label}</span>
          <PickerChevron className="opacity-100" />
        </Button>
      </PopoverTrigger>
      <PopoverPortal>
        <PopoverContent
          align="start"
          className="w-56 p-0"
          onInteractOutside={() => {
            pressedOutsideRef.current = true;
          }}
          // Focus returns to the code, not to the button.
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <LanguageList language={language} onSelect={onSelect} />
        </PopoverContent>
      </PopoverPortal>
    </Popover>
  );
}

function LanguageList({
  language,
  onSelect,
}: Readonly<{ language: string; onSelect: (id: string) => void }>) {
  const [query, setQuery] = useState("");
  return (
    <Command
      shouldFilter={false}
      label="Code languages"
      defaultValue={language}
    >
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder="Search languages"
      />
      <CommandList>
        <CommandEmpty>No languages found.</CommandEmpty>
        {searchCodeLanguages(query).map(({ id, label }) => (
          <CommandItem key={id} value={id} onSelect={() => onSelect(id)}>
            <CheckIcon
              aria-hidden
              weight="bold"
              className={cn("size-4", id !== language && "opacity-0")}
            />
            <span className="truncate">{label}</span>
          </CommandItem>
        ))}
      </CommandList>
    </Command>
  );
}

function CopyCodeButton({ getCode }: Readonly<{ getCode: () => string }>) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(getCode());
      setCopied(true);
    } catch {
      toast.error("Couldn't copy the code.");
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label="Copy code"
        className="-mr-1.5 ml-auto hover:bg-foreground/10 dark:hover:bg-foreground/10"
        onClick={() => void copyCode()}
      >
        {copied ? (
          <CheckIcon aria-hidden weight="bold" />
        ) : (
          <CopyIcon aria-hidden />
        )}
      </Button>
      <span role="status" className="sr-only">
        {copied ? "Code copied" : null}
      </span>
    </>
  );
}

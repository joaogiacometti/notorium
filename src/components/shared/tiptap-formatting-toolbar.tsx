"use client";

import {
  BracketsCurlyIcon,
  CodeIcon,
  ImageIcon,
  LinkIcon,
  ListBulletsIcon,
  ListChecksIcon,
  ListNumbersIcon,
  QuotesIcon,
  TableIcon,
  TextBIcon,
  TextboxIcon,
  TextHOneIcon,
  TextHThreeIcon,
  TextHTwoIcon,
  TextItalicIcon,
} from "@phosphor-icons/react/ssr";
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { Fragment } from "react";
import { moveToolbarFocus } from "@/components/shared/toolbar-focus";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { CLOZE_MARK } from "@/lib/editor/cloze";
import { labelWithShortcut } from "@/lib/shortcuts/format";
import { useIsMac } from "@/lib/shortcuts/use-is-mac";

interface TiptapFormattingToolbarProps {
  editor: Editor;
  imageUploadPending: boolean;
  /** Set where words can become blanks, as in the text of a cloze card. */
  cloze?: boolean;
  onEditLink: () => void;
  onSelectImage: () => void;
}

interface ToolbarAction {
  active?: boolean;
  disabled?: boolean;
  group: string;
  icon: React.ReactNode;
  label: string;
  /** The registered shortcut its tooltip names. */
  shortcutId?: string;
  /** Writes the label beside the icon, for the action this field is about. */
  prominent?: boolean;
  run: () => void;
}

/**
 * Exposes the shared rich-text commands in a compact, keyboard-accessible bar.
 * @example <TiptapFormattingToolbar editor={editor} onEditLink={openLink} />
 */
export function TiptapFormattingToolbar({
  editor,
  imageUploadPending,
  cloze = false,
  onEditLink,
  onSelectImage,
}: Readonly<TiptapFormattingToolbarProps>) {
  const isMac = useIsMac();
  const active = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) => ({
      blockquote: currentEditor.isActive("blockquote"),
      bold: currentEditor.isActive("bold"),
      bulletList: currentEditor.isActive("bulletList"),
      canToggleBlank: cloze && currentEditor.can().toggleCloze(),
      code: currentEditor.isActive("code"),
      codeBlock: currentEditor.isActive("codeBlock"),
      heading1: currentEditor.isActive("heading", { level: 1 }),
      heading2: currentEditor.isActive("heading", { level: 2 }),
      heading3: currentEditor.isActive("heading", { level: 3 }),
      inBlank: cloze && currentEditor.isActive(CLOZE_MARK),
      italic: currentEditor.isActive("italic"),
      link: currentEditor.isActive("link"),
      orderedList: currentEditor.isActive("orderedList"),
      taskList: currentEditor.isActive("taskList"),
    }),
  });
  const chain = () => editor.chain().focus();
  const blankAction: ToolbarAction = {
    label: active.inBlank ? "Remove blank" : "Add blank",
    icon: <TextboxIcon aria-hidden />,
    group: "cloze",
    shortcutId: "flashcard-cloze-toggle",
    prominent: true,
    disabled: !active.canToggleBlank,
    run: () => chain().toggleCloze().run(),
  };
  const actions: ToolbarAction[] = [
    ...(cloze ? [blankAction] : []),
    {
      label: "Heading 1",
      icon: <TextHOneIcon aria-hidden />,
      group: "heading",
      active: active.heading1,
      run: () => chain().toggleHeading({ level: 1 }).run(),
    },
    {
      label: "Heading 2",
      icon: <TextHTwoIcon aria-hidden />,
      group: "heading",
      active: active.heading2,
      run: () => chain().toggleHeading({ level: 2 }).run(),
    },
    {
      label: "Heading 3",
      icon: <TextHThreeIcon aria-hidden />,
      group: "heading",
      active: active.heading3,
      run: () => chain().toggleHeading({ level: 3 }).run(),
    },
    {
      label: "Bold",
      icon: <TextBIcon aria-hidden />,
      group: "inline",
      active: active.bold,
      run: () => chain().toggleBold().run(),
    },
    {
      label: "Italic",
      icon: <TextItalicIcon aria-hidden />,
      group: "inline",
      active: active.italic,
      run: () => chain().toggleItalic().run(),
    },
    {
      label: "Inline code",
      icon: <CodeIcon aria-hidden />,
      group: "inline",
      active: active.code,
      run: () => chain().toggleCode().run(),
    },
    {
      label: "Bullet list",
      icon: <ListBulletsIcon aria-hidden />,
      group: "list",
      active: active.bulletList,
      run: () => chain().toggleBulletList().run(),
    },
    {
      label: "Numbered list",
      icon: <ListNumbersIcon aria-hidden />,
      group: "list",
      active: active.orderedList,
      run: () => chain().toggleOrderedList().run(),
    },
    {
      label: "Task list",
      icon: <ListChecksIcon aria-hidden />,
      group: "list",
      active: active.taskList,
      run: () => chain().toggleTaskList().run(),
    },
    {
      label: "Quote",
      icon: <QuotesIcon aria-hidden />,
      group: "block",
      active: active.blockquote,
      run: () => chain().toggleBlockquote().run(),
    },
    {
      label: "Code block",
      icon: <BracketsCurlyIcon aria-hidden />,
      group: "block",
      active: active.codeBlock,
      run: () => chain().toggleCodeBlock().run(),
    },
    {
      label: "Link",
      icon: <LinkIcon aria-hidden />,
      group: "insert",
      active: active.link,
      run: onEditLink,
    },
    {
      label: "Table",
      icon: <TableIcon aria-hidden />,
      group: "insert",
      run: () =>
        chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
    },
    {
      label: imageUploadPending ? "Uploading image" : "Image",
      icon: imageUploadPending ? <Spinner /> : <ImageIcon aria-hidden />,
      group: "insert",
      disabled: imageUploadPending,
      run: onSelectImage,
    },
  ];

  return (
    <TooltipProvider>
      <div
        role="toolbar"
        aria-label="Text formatting"
        aria-orientation="horizontal"
        onKeyDown={moveToolbarFocus}
        className="flex shrink-0 flex-nowrap items-center gap-y-1 overflow-x-auto border-b px-2 py-1 bg-muted/50 sm:flex-wrap sm:overflow-visible"
      >
        {actions.map((action, index) => (
          <Fragment key={action.label}>
            {index > 0 && actions[index - 1]?.group !== action.group ? (
              <Separator
                orientation="vertical"
                className="mx-1 data-[orientation=vertical]:h-5"
              />
            ) : null}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant={action.active ? "secondary" : "ghost"}
                  size={action.prominent ? "sm" : "icon-sm"}
                  tabIndex={-1}
                  aria-label={action.prominent ? undefined : action.label}
                  aria-pressed={action.active}
                  disabled={action.disabled}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={action.run}
                >
                  {action.icon}
                  {action.prominent ? action.label : null}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {labelWithShortcut(action.label, action.shortcutId, isMac)}
              </TooltipContent>
            </Tooltip>
          </Fragment>
        ))}
      </div>
    </TooltipProvider>
  );
}

export const EDITOR_ROOT_ATTRIBUTE = "data-tiptap-editor-root";

/**
 * Toolbar buttons sit outside the Tab order so Tab moves between fields, not
 * through every formatting command. Alt+F10 in the text enters the toolbar
 * (the CKEditor/TinyMCE convention). Returns whether the key was handled.
 * @example handleKeyDown: (view, event) => focusToolbarOnShortcut(event, view.dom)
 */
export function focusToolbarOnShortcut(
  event: Pick<KeyboardEvent, "altKey" | "key" | "preventDefault">,
  editorText: Element,
): boolean {
  if (!event.altKey || event.key !== "F10") return false;
  const firstButton = editorText
    .closest(`[${EDITOR_ROOT_ATTRIBUTE}]`)
    ?.querySelector<HTMLButtonElement>(
      '[role="toolbar"] button:not(:disabled)',
    );
  if (!firstButton) return false;
  event.preventDefault();
  firstButton.focus();
  return true;
}

"use client";

import {
  ColumnsPlusLeftIcon,
  ColumnsPlusRightIcon,
  RowsPlusBottomIcon,
  RowsPlusTopIcon,
  TrashIcon,
} from "@phosphor-icons/react/ssr";
import { PluginKey } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { useEffect } from "react";
import { ToolbarDivider } from "@/components/shared/toolbar-button";
import { Button } from "@/components/ui/button";

const TABLE_CONTROLS_PLUGIN_KEY = new PluginKey("tableControlsBubbleMenu");
const TABLE_CONTROLS_PADDING = 8;

const appendToBody = () => document.body;
const shouldShowTableControls = ({ editor }: { editor: Editor }) =>
  editor.isActive("table");

function editorScrollBoundary(editor: Editor): HTMLElement | undefined {
  return editor.view.dom.closest<HTMLElement>(".tiptap-wrapper") ?? undefined;
}

interface TiptapTableControlsProps {
  editor: Editor;
}

export type TableAction = {
  label: string;
  /** An icon, or for a delete the word for what goes. */
  content: React.ReactNode;
  command: () => void;
  destructive?: boolean;
};

/**
 * Returns the ordered list of table manipulation actions for the bubble menu.
 * @example const actions = buildTableActions(editor)
 */
export function buildTableActions(editor: Editor): TableAction[] {
  const chain = () => editor.chain().focus();
  return [
    {
      label: "Add row above",
      content: <RowsPlusTopIcon aria-hidden />,
      command: () => chain().addRowBefore().run(),
    },
    {
      label: "Add row below",
      content: <RowsPlusBottomIcon aria-hidden />,
      command: () => chain().addRowAfter().run(),
    },
    {
      label: "Add column left",
      content: <ColumnsPlusLeftIcon aria-hidden />,
      command: () => chain().addColumnBefore().run(),
    },
    {
      label: "Add column right",
      content: <ColumnsPlusRightIcon aria-hidden />,
      command: () => chain().addColumnAfter().run(),
    },
    {
      label: "Delete row",
      content: "Row",
      command: () => chain().deleteRow().run(),
      destructive: true,
    },
    {
      label: "Delete column",
      content: "Column",
      command: () => chain().deleteColumn().run(),
      destructive: true,
    },
    {
      label: "Delete table",
      content: "Table",
      command: () => chain().deleteTable().run(),
      destructive: true,
    },
  ];
}

/** Bubble menu that appears when the cursor is inside a table cell. */
export function TiptapTableControls({ editor }: TiptapTableControlsProps) {
  const actions = buildTableActions(editor);
  const insertActions = actions.filter((a) => !a.destructive);
  const deleteActions = actions.filter((a) => a.destructive);

  useEffect(() => {
    // BubbleMenu listens on window scroll only. Capture ancestor scrolls so
    // the menu follows the cell (and hides when scrolled out of view) inside
    // .tiptap-wrapper regardless of when EditorContent mounts editor.view.dom.
    const handleScroll = (event: Event) => {
      if (editor.isDestroyed || !editor.isActive("table")) return;
      const target = event.target;
      if (
        target instanceof Node &&
        target !== document &&
        !target.contains(editor.view.dom)
      ) {
        return;
      }
      editor.view.dispatch(
        editor.state.tr.setMeta(TABLE_CONTROLS_PLUGIN_KEY, "updatePosition"),
      );
    };
    document.addEventListener("scroll", handleScroll, {
      capture: true,
      passive: true,
    });
    return () => document.removeEventListener("scroll", handleScroll, true);
  }, [editor]);

  return (
    <BubbleMenu
      pluginKey={TABLE_CONTROLS_PLUGIN_KEY}
      editor={editor}
      appendTo={appendToBody}
      resizeDelay={0}
      shouldShow={shouldShowTableControls}
      options={{
        strategy: "fixed",
        placement: "top-start",
        offset: 8,
        flip: () => ({
          padding: TABLE_CONTROLS_PADDING,
          boundary: editorScrollBoundary(editor),
        }),
        shift: () => ({
          padding: TABLE_CONTROLS_PADDING,
          boundary: editorScrollBoundary(editor),
        }),
        hide: () => ({
          boundary: editorScrollBoundary(editor),
        }),
      }}
      className="fixed z-overlay flex max-w-[calc(100vw-1rem)] flex-wrap items-center gap-0.5 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md"
    >
      {insertActions.map((action) => (
        <TableActionButton key={action.label} action={action} />
      ))}
      <ToolbarDivider />
      {/* No icon tells a row's delete from a column's, so one trash can leads
          and each delete is a word. */}
      <TrashIcon aria-hidden className="ml-1 size-4.5 text-destructive" />
      {deleteActions.map((action) => (
        <TableActionButton key={action.label} action={action} />
      ))}
    </BubbleMenu>
  );
}

function TableActionButton({ action }: Readonly<{ action: TableAction }>) {
  return (
    <Button
      type="button"
      variant="ghost"
      size={action.destructive ? "sm" : "icon-sm"}
      title={action.label}
      aria-label={action.label}
      onClick={action.command}
      className={
        action.destructive
          ? "px-1.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
          : undefined
      }
    >
      {action.content}
    </Button>
  );
}

"use client";

import { PluginKey } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Trash2,
} from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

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
  icon: React.ReactNode;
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
      icon: <ArrowUp className="size-3.5" />,
      command: () => chain().addRowBefore().run(),
    },
    {
      label: "Add row below",
      icon: <ArrowDown className="size-3.5" />,
      command: () => chain().addRowAfter().run(),
    },
    {
      label: "Add column left",
      icon: <ArrowLeft className="size-3.5" />,
      command: () => chain().addColumnBefore().run(),
    },
    {
      label: "Add column right",
      icon: <ArrowRight className="size-3.5" />,
      command: () => chain().addColumnAfter().run(),
    },
    {
      label: "Delete row",
      icon: <Trash2 className="size-3.5" />,
      command: () => chain().deleteRow().run(),
      destructive: true,
    },
    {
      label: "Delete column",
      icon: <Trash2 className="size-3.5" />,
      command: () => chain().deleteColumn().run(),
      destructive: true,
    },
    {
      label: "Delete table",
      icon: <Trash2 className="size-3.5" />,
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
      className="fixed z-overlay flex max-w-[calc(100vw-1rem)] items-center gap-0.5 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md"
    >
      {insertActions.map((action) => (
        <Button
          key={action.label}
          type="button"
          variant="ghost"
          size="icon-sm"
          title={action.label}
          aria-label={action.label}
          onClick={action.command}
        >
          {action.icon}
        </Button>
      ))}
      <Separator
        orientation="vertical"
        className="mx-0.5 data-[orientation=vertical]:h-5"
      />
      {deleteActions.map((action) => (
        <Button
          key={action.label}
          type="button"
          variant="ghost"
          size="icon-sm"
          title={action.label}
          aria-label={action.label}
          onClick={action.command}
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          {action.icon}
        </Button>
      ))}
    </BubbleMenu>
  );
}

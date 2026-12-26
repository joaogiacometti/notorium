import { flip, shift, size } from "@floating-ui/dom";
import { Extension } from "@tiptap/core";
import { Suggestion, type SuggestionOptions } from "@tiptap/suggestion";

const PICKER_VIEWPORT_PADDING = 8;
const PICKER_MAX_WIDTH = 288;
const PICKER_MAX_HEIGHT = 320;

/** The note a picked `[[` suggestion links to. */
export interface NoteLinkChoice {
  noteId: string;
  label: string;
}

export type NoteLinkSuggestionRender = SuggestionOptions<
  NoteLinkChoice,
  NoteLinkChoice
>["render"];

/**
 * Typing `[[` starts a note search; picking a result replaces the typed text
 * with a note link. The UI is supplied through `render`.
 */
export const NoteLinkSuggestion = Extension.create<{
  render: NoteLinkSuggestionRender;
}>({
  name: "noteLinkSuggestion",
  // Above the editor's Enter handlers, so Enter picks while the list is open.
  priority: 200,

  addOptions() {
    return { render: undefined };
  },

  addProseMirrorPlugins() {
    return [
      Suggestion<NoteLinkChoice, NoteLinkChoice>({
        editor: this.editor,
        char: "[[",
        allowSpaces: true,
        allowedPrefixes: null,
        // Use our own flip so flip, shift, and size share the same viewport
        // padding in Floating UI's recommended order.
        flip: false,
        floatingUi: {
          strategy: "fixed",
          middleware: [
            flip({ padding: PICKER_VIEWPORT_PADDING }),
            shift({ padding: PICKER_VIEWPORT_PADDING }),
            size({
              padding: PICKER_VIEWPORT_PADDING,
              apply({ availableWidth, availableHeight, elements }) {
                const maxWidth = Math.min(
                  PICKER_MAX_WIDTH,
                  Math.max(0, Math.floor(availableWidth)),
                );
                const maxHeight = Math.min(
                  PICKER_MAX_HEIGHT,
                  Math.max(0, Math.floor(availableHeight)),
                );
                Object.assign(elements.floating.style, {
                  width: `${maxWidth}px`,
                  maxHeight: `${maxHeight}px`,
                });
              },
            }),
          ],
        },
        command: ({ editor, range, props }) => {
          editor
            .chain()
            .focus()
            .insertContentAt(range, [
              { type: "noteLink", attrs: props },
              { type: "text", text: " " },
            ])
            .run();
        },
        render: this.options.render,
      }),
    ];
  },
});

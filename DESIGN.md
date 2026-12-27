# Design System

Read this before changing UI. These are shared design decisions, not a feature
specification. Components own their exact markup and defaults;
[theme tokens](./src/app/globals.css) own color, radius, shadow, and layer values.
Update this file when a shared convention changes, not whenever a control changes.

The test for a line: would the next UI change on a different surface go wrong
without it? What one surface does (its gestures, menu contents, option names)
belongs to its component and tests, even under a feature heading below.

## What makes studying pleasant

Make the next action easy to find and give feedback close to the action.
When feedback appears below the fold on a phone, scroll it into view.
An empty collection needs a way to start. A filtered list needs a way to
broaden the search. A failed read needs a retry. Keep independent actions available
during saves. Preserve the draft on failure and never let a late response
erase newer edits. Describe progress without pressure to keep a streak or
claims about what someone has mastered.

Keep common actions at the same menu level. A touch user must be able to
discover them without hovering. Keep inactive controls visually quiet and
reserve persistent emphasis for the current selection or an open panel.
During hover and focus, keep icons sharp, preserve hit areas and fit the
highlight to the surrounding shape. Keep hints clear of the material.
Make data and actions revealed on hover available by keyboard and touch.

Check the whole interaction on a narrow phone and desktop in light and dark
themes. Include keyboard focus, pointer hover, repeated actions, reduced motion
and recovery after a failed request. A learner should always know what changed
and be able to continue without waiting for decoration.

## Primitives first

Reuse existing components rather than rebuilding their appearance or behavior.
Compose `src/components/ui/` primitives. Edit them only to change a default for
every caller (focus ring, close button), never to fit one surface.

| Need                            | Use                                                           |
| ------------------------------- | ------------------------------------------------------------- |
| Dialog, sheet, tooltip, popover | Matching `src/components/ui/` primitive, not raw Radix        |
| Close in a custom dialog header | `DialogCloseButton`                                           |
| Editable field                  | `Field` + `FieldLabel` + input, textarea, or select primitive |
| Standard action                 | `Button`; `AsyncButtonContent` for pending content            |
| Spinner                         | `Spinner`, sized like the icon it replaces                    |
| Status pill                     | `StatusToneBadge`                                             |
| Top header bar and actions      | `PageTopBar`                                                  |
| Detail page                     | `DetailPageLayout`                                            |
| Feature index                   | `FeaturePageShell`                                            |
| List of records                 | `ManagerDataTable` (frameless list, no outer `Card`)          |
| List search                     | `SearchInput`                                                 |
| Pick-one dropdown               | `OptionSelect`, never a bare `SelectValue`                    |
| Keyboard shortcut               | `Kbd`, one per key or chord                                   |
| Setting                         | `SettingsRow` in a `SettingsGroup` inside a `SettingsPage`    |

Page components live in [shared components](./src/components/shared/). Raw buttons
are for custom controls such as segmented toggles and drop zones, not ordinary actions.

## Page frames and spacing

- One bar sits above the content: `PageTopBar`. It holds, in order, the menu
  button (below `lg`), the breadcrumb, page-level actions (`size-9` icon buttons
  and autosave feedback), and the assistant launcher pinned on the right.
- Never repeat the page title below `PageTopBar`. Every page has one `h1`:
  `PageTopBar`'s `current` crumb. Every document kind (notes, files, quizzes,
  concept maps) shows its title there and changes it through **Rename** in its
  actions menu, never through a field on the page.
- A section is one page, not views behind tabs. A recurring task gets its own
  sidebar link with a count, like Review, instead of a button on a list page.
- Section indexes use `FeaturePageShell`: the page fits the viewport at every
  width and its content fills it with `min-h-0 flex-1`, owning the one scroll
  region. Detail pages use `DetailPageLayout` and scroll the document. Choose a
  supported width instead of rebuilding the frame or adding body padding. Never
  nest one scroll region inside another; the one exception is a viewport too
  short for the shell's `min-h-128` floor, where the page scrolls as a whole.
- Use `dvh` only for frames whose document does not scroll (the shells above);
  cap overlay heights with `svh`.
- Portal popovers and floating menus (`PopoverPortal` or Floating UI
  `mount`/`appendTo`), keep an 8px viewport margin, flip and bound their height
  to available space with internal scrolling, and follow both container and page
  scroll (hiding when an editor anchor scrolls out of view).
- Note workspaces own their full-width layout for zen mode. Review sessions
  are in-flow pages with the sidebar hidden, not modal overlays or scroll locks.
- When changing a page or header, update its matching `loading.tsx` and
  `PageTopBarSkeleton` so loading and loaded layouts agree. Skeletons mirror the
  loaded boxes (heights, counts, frame); routes and in-page loading states that
  show the same view share one skeleton.
- Use the spacing roles below instead of near-matching one-off values. Container
  and dialog components own their frame padding; scrolling editor dialogs keep
  header/body/footer separate, with a border above footer actions.

| Role                               | Convention                                                     |
| ---------------------------------- | -------------------------------------------------------------- |
| Header → body; between form fields | `gap-4`, `mb-4`, or `space-y-4`                                |
| Label → control                    | `Field` defaults; label rows with inline actions use `min-h-6` |
| Title → metadata                   | `gap-1`                                                        |
| Inline icon + text                 | `gap-1` for `text-xs`; `gap-1.5`–`gap-2` for larger text       |
| Top bar actions                    | `size-9` icon buttons with `gap-1`                             |

## Lists and tables

- A list of records is one flat pattern everywhere: a single-row toolbar on
  desktop (wrapping cleanly on narrow screens) above a frameless
  `ManagerDataTable` with hairline row dividers directly on the canvas — no
  outer `Card`, no column header bar, and no shaded header/footer slabs.
  Toolbar controls share the `h-9` height; primary create actions use a short
  label such as "Create" below `sm`.
- A filter set away from its default takes `clearableTriggerClass` (selected
  fill and weight) and swaps its chevron for a `ClearFilterButton`, the same
  clear `SearchInput` shows.
  Changing a filter or the search keeps the other controls and resets the page.
- When a list opens a detail page, keep its search, filters, page and page
  size in the URL. Both browser Back and the parent breadcrumb return to
  those results and restore the scroll position when possible. The sidebar
  opens the default list.
- Row checkboxes reveal on row hover, focus, or active selection on fine
  pointers (staying subtly visible on touch devices). Selecting rows swaps the
  toolbar for select-all, "N selected", and icon actions with tooltips, ending
  with Clear selection; nothing else moves.
- A note on one row that has its own actions (a triage suggestion, say) goes
  on a `ManagerRowDetail` line under the row, across every column, with its
  actions at the row's right edge, never inside the primary cell. The row and
  its line hover and select as one.
- The footer is one quiet hairline row: the count and page as muted
  `tabular-nums` text ("72 flashcards · Page 1 of 2"), then ghost previous/next
  icon buttons, with no page-size picker. With one page, only the count shows.
  The text is a `role="status"` so count changes are announced.
  `ManagerDataTable` owns row density and footer markup.
- Below `sm`, secondary columns hide and their value moves under the primary
  cell as muted `text-xs` metadata. Folder paths display with `›` separators
  (`formatFolderPath`), matching the breadcrumb chevron, instead of raw `::`.

## Copy

- Titles, buttons, menu items, and labels use sentence case. Capitalize only proper
  nouns, acronyms (PDF), and app section names (Review, Flashcards). Flashcard
  Front/Back labels stay uppercase across read and edit surfaces; other uppercase
  labels identify read-only sections.
- One label per action everywhere it appears, verb first: **Create** makes a new
  object (Create folder), **Add** brings in a file (Add file).
- Placeholders that trail off end with `…`, not three periods. Never render
  visible in-progress copy (`Saving…`, `Loading…`, `Searching…`); communicate
  pending work with visual loaders and `sr-only` status text instead.
- Destructive menu items use `DropdownMenuItem variant="destructive"`.

## Loading and confirmation feedback

- **Action buttons:** Keep the original action label visible alongside a
  leading spinner (replacing any leading icon) and mark the button `disabled`
  with `aria-busy="true"` via `AsyncButtonContent` — never swap the label to a
  gerund with `…`. Icon-only buttons and picker chevrons swap their icon in
  place to a spinner so dimensions never shift.
- **Surfaces and inline waits:** Use `Skeleton` matching the incoming layout
  (search rows, TOC items, images, drafted cards), `IndeterminateProgressBar`
  for background uploads or file reads, a quiet `Spinner` for full-surface
  waits, or pulsing dots for an awaiting AI reply.
  Pair every visual-only loader with an `sr-only` status label.
- **Background saves:** Frequent single-item writes that are reversible and
  safe to retry (review grades, Study later, Archive, and undoing them) show
  their result at once and save behind it; Undo is offered right away, and the
  next card and the session summary never wait for them. A failed save restores
  the saved state with an error toast. `useBeforeUnload` guards closing the tab while a save is pending; an exit
  that must land on fresh data (review) waits with its control pending. Word
  results by what the learner did (`3 reviews done.`), not by what the server
  confirmed.
- **Autosave:** Use a quiet `size-9` icon slot in `PageTopBar` (spinner while
  saving, brief muted check after saving, subtle warning icon with tooltip when
  the draft is invalid) and show a visible Retry button only when a save fails
  (`DocumentAutosaveFeedback`).
- **Confirmation toasts:** Show a brief `toast.success` when an action closes
  or leaves a surface and the confirmed result is no longer visible where the
  user lands (exiting review mid-session with saved reviews, saving an inline
  review edit, triage merge/rewrite/split). Keep direct-manipulation dialogs
  whose result appears in place, settings, and exits that already displayed a
  summary quiet; toast errors on failure.

## Surfaces, color, and type

Use a playful welcome and a quiet study surface. Keep Noto the cat and
occasional jokes at entry, empty states, and completion. Leave them out of
questions, study material, corrections, and errors. Give feedback about the
work the learner completed. Keep position, progress, and accuracy distinct.

Use `bg-scene` for illustrated surfaces, `bg-sidebar` for navigation, and
`bg-card` for paper and controls. Reserve illustration colors for artwork,
decorative icon backgrounds, and colors learners pick for their own material.
Use the theme foreground for text on those tints. A heavier lower edge can
distinguish a card or an answer choice. Avoid decorative shadows and nested
bordered panels.

Settings are divided rows, not cards: title and description on the left, the
control on the right, richer content below. They save on change (fields on
Enter or blur) without Save buttons or success toasts; failures toast and keep
the edit. Ordinary actions there use outline buttons, the destructive one
outline with destructive text, in a last group with `tone="danger"`.
Use `Card` for panels, plain `border-border`, and theme radius defaults: controls
and badges use `rounded-md`, panels/dialogs `rounded-lg`, illustrated surfaces
`rounded-2xl` or `rounded-3xl`. Reserve `rounded-full` for avatars, status dots,
and progress bars. Floating surfaces may use `shadow-md` and above.

Use semantic theme colors, not hardcoded palette classes or per-component hex
values. Use `bg-muted/50` for neutral row hover and `bg-muted` for selection
with a second cue such as text color, weight or a mark. Navigation uses
the corresponding sidebar tokens. Buttons keep their variant’s hover treatment.
Primary marks the main action and selection. Use `ring` for focus. Intent colors
communicate status through [status tones](./src/lib/ui/status-tones.ts), not bespoke per-status maps; review
grades map to tones once, in `gradeTones`.

| Text role               | Convention                                                          |
| ----------------------- | ------------------------------------------------------------------- |
| Page/detail title       | `text-2xl font-bold tracking-tight`                                 |
| Section heading         | `text-base font-semibold tracking-tight`                            |
| Read-only section label | `text-xs font-medium uppercase tracking-wide text-muted-foreground` |
| Record metadata         | Muted `text-xs`, beside or beneath the title                        |

Metadata is text, not a badge or form control. Its links size to their text and
open a new tab from dialogs/review sessions to preserve drafts and progress.
Keep created/updated timestamps in lists, not detail headers.

Icons are Phosphor. Each concept has one icon everywhere it appears, and icons
that share a list, menu, or toolbar must differ in silhouette, not in inner
detail or color. Opposites such as zoom in and out may match; actions that would
share an icon are told apart by a word.

- **Weight carries meaning.** A document the learner has is solid; folders,
  actions, and kinds to create or count are outlined. Thin marks (carets,
  straight arrows, plus, minus, check, close, the three dots) are `bold`, or
  they fade at small sizes.
- **Size:** buttons, menu items, and selects size their own icons. Elsewhere use
  `size-4.5` beside `text-sm` and `size-4` beside `text-xs`. Bold marks are
  `size-4` everywhere, smaller only inside a small shape such as a checkbox.
- **Color:** icons take the text color around them; never give a document kind
  a color of its own.
- Phosphor doesn't hide its icons from screen readers: pass `aria-hidden`, and
  name the control instead.

App concepts come from [`CONCEPT_ICONS`](./src/components/shared/concept-icons.ts)
and document kinds from `DOCUMENT_KIND_ICONS`, or `DocumentIcon` for an actual
document. `SparkleIcon` opens the assistant only, so other AI actions pick an
icon for what they do. Overflow menus use `DotsThreeVerticalIcon`, copying uses
`CopyIcon` (`ClipboardTextIcon` for plain text), and uploads show
`UploadSimpleIcon`. Popover pickers share `pickerTriggerClass` and
`PickerChevron` with `Select`. A create button shows `PlusIcon`; create items in
menus and search show the object's icon so the list stays scannable.

Dashed borders use `muted-foreground` rather than `--border` (gaps halve a
hairline's contrast):

- Static empty state: `border border-dashed border-muted-foreground/45 bg-muted/20 text-center`, non-interactive.
- Interactive dropzone / drop strip: `border-dashed border-muted-foreground/70 bg-muted/20` (≥ 3:1 across themes; `border-2` on full dropzones) with primary hover feedback.
- Active drop target: solid `border-primary bg-primary/10` on drag-over (or `ring-1 ring-inset ring-primary bg-primary/10` on rows inside a scroll container so the highlight never clips).

## Dialogs

- Return focus to the opener on dismissal. Let `DialogContent` focus the
  first field or choose one in `onOpenAutoFocus`. A child's `autoFocus`
  runs before the dialog can remember the opener.
- Every dialog and sheet closes with the same 36px ghost icon button;
  custom headers place `DialogCloseButton` instead of building one.
- Form dialogs end with `DialogFooter`: an outline **Cancel** (`DialogClose`)
  then the primary submit. Footers keep the primitive's spacing.
- Destructive actions are never the primary, default, or autofocused button.
  Confirm irreversible actions and bulk mutations, naming the object in the
  title.
- Open at most one dialog on top of another, and only to confirm.
- Leaving state that lives only in the page (a quiz attempt with answers)
  asks first: `useLeaveGuard` covers links, reload, and closing the tab, and
  shell code navigates with `useGuardedRouter`. Pending writes only need
  `useBeforeUnload`.

## Accessibility

These hold in every theme, Halloween included; WCAG 2.2 AA is the floor.

- Focus is a solid `ring-2 ring-ring`, never a translucent ring. `--ring` keeps
  3:1 against background, card, and muted.
- Text needs 4.5:1. A boundary that is a control's only cue (checkbox edge,
  switch track, dropzone) needs 3:1, so it uses `muted-foreground`, not `input`.
- Targets are at least 24px; standard controls are `h-9`/`size-9`.
- Icon-only buttons need an `aria-label` and a tooltip. On phones, a page's
  standalone action keeps a short label unless its icon is universal (close,
  search, menu, more, arrows). Row-selection action bars stay icon-only at
  every width.
- When a floating listbox keeps keyboard focus in an input or editor, link the
  field with `aria-controls` and `aria-activedescendant` while open and scroll
  the active option into view.
- Every keyboard shortcut uses a modifier (Ctrl/⌘ or Alt/⌥) or a non-character
  key (Enter, Esc, arrows, Tab); never a lone letter, digit, or symbol. The
  exceptions run on every item. In review, press Enter or Space to reveal
  the answer and again to grade it Good. Keys 1–4 select a grade. In a quiz,
  1–5 choose an answer. A drawing surface may give its tools single letters
  like drawing apps (V select, H hand, P pen, E eraser), only while it is open
  and never in a text field. Match the typed `event.key` so
  every layout matches its labels, and fall back to `event.code` only when Alt
  changes the character (macOS Option). Register every shortcut in
  [the registry](./src/lib/shortcuts/registry.ts).

## Z-index layers

Use named layers from `globals.css`; [the layer test](./src/app/z-index-layers.test.ts)
guards against numeric/arbitrary utilities outside shadcn primitives.

| Utility       | Role                                                 |
| ------------- | ---------------------------------------------------- |
| `z-raised`    | Content above siblings, such as sticky table headers |
| `z-chrome`    | Sticky page bars, mobile header, global sidebar      |
| `z-immersive` | Note, reader and concept map zen mode                |
| `z-overlay`   | Dialogs, sheets, menus, popovers, selects, tooltips  |

Overlays share one layer and stack by portal DOM order. Fix the portal host or
opening order when something is hidden; do not raise a component's z-index to win.
Navigation from a dialog to another surface closes the originating dialog first;
controls belonging to that dialog remain within its focus boundary.

Zen mode is a CSS overlay, not the browser Fullscreen API. Toasts manage their own
layer. Third-party internals may use scoped raw z-index values within their own
stacking context. Add a layer only for a genuinely new UI tier, updating the theme,
this table, and the layer test together.

## Reading and editing

- **PDFs and EPUBs:** on desktop outside zen mode, `PageTopBar` holds the title
  and file actions and the reading bar sits directly above the text. On phones
  and in zen mode, `PageTopBar` gives way to a single slim translucent top
  title bar (carrying the menu button on phones) and a bottom reading bar that
  float over the text and slide away together while reading down; a drag or
  scroll up, a tap (on PDFs, in the middle, since the sides turn the page), or
  the mouse at either edge brings them back. The text
  keeps clear of floating bars and never resizes when they move. Page color
  recolors the paper only, independent of the app theme. Selected text gets one
  floating bar.
- **Flashcards:** reuse `FlashcardCardEditor` everywhere. One toolbar follows the
  focused face; Front and muted Back form one panel matching the review card.
  A cloze or a picture answers in place, so its card is a single face.
  Faces grow with content, never scroll independently, and only empty create
  editors need a minimum-height floor. Review editing stays inline, with
  Cancel/Save in the session footer, not another dialog.
- **Review scrolling:** the session owns one scroll region. New cards start at
  the top; revealing Back anchors its start while rendering, until the user scrolls.

## Assistant and proposal review

The assistant is one shared collapsible right sidebar, not a floating widget or a
new conversation per surface. Desktop layouts reserve space for it; on mobile it
covers the page and minimizes back to the task. Reuse `AssistantLauncherButton`
in page/session/dialog headers and zen mode.

Dialogs and review sessions host the same assistant inside their own focus/scroll
boundary. Nested hosts restore the previous host on close. Do not expose chat by
raising its layer. The slash-command menu stays in flow above the composer field,
using the shared Command primitives; keyboard focus stays in the textarea.
While learning support is off, an indicator separate from the material-context
label says so and offers to turn it back on.

Proposals are reviewed where they change content, not in another overlay:

- Flashcard edits show per-field Accept/Discard controls inside affected inputs;
  unchanged fields remain editable.
- New cards the AI drafts are reviewed in the shared `DraftedCardList`.
- Note edits replace the editor with a read-only document preview and one
  `DocumentEditReviewControls` bar for the whole proposal. Title changes show
  original and suggested text together. Chat shows only a compact outcome.
- Additions use success intent colors; removals use danger colors and strikethrough.
  Decorations never become stored content. Resolve proposals before saving;
  acceptance uses normal persistence and undo.

Proposal validity and approval rules belong in
[Behavior Contracts](./docs/behavior-contracts.md#assistant-trust-and-approval),
not this visual guide.

## Motion

Use narrow transitions: colors for hover/focus, opacity/transform for motion.
Animate progress with `transition-[width]`. Keep `transition-all` out of custom controls.
Gate entrance, exit and loading animations with `motion-safe:`. Keep transitions
for repeated actions at 200ms or less. With reduced motion, apply changes
immediately, including those triggered from JavaScript.

Swap a whole surface (the review card, a quiz question) with
[`runViewMotion`](./src/lib/ui/view-motion.ts) and key its CSS on the `data-*`
attributes it sets. Only the named element is captured, so the rest of the page
stays live and the next action cuts the motion short. A surface can be as tall
as the screen: move it a fixed distance, never a share of its own size, skip
rotation, and fade the old view out before the new one appears so two texts
never overlap.

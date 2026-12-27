"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import {
  Controller,
  type FieldError as FieldValidationError,
  type UseFormReturn,
  useWatch,
} from "react-hook-form";
import type { useActiveFlashcardEditor } from "@/components/assistant/use-active-flashcard-editor";
import { FlashcardFace } from "@/components/flashcards/shared/flashcard-face";
import { SpeakFrontToggle } from "@/components/flashcards/shared/speak-front-toggle";
import { LazyTiptapEditor as TiptapEditor } from "@/components/shared/lazy-tiptap-editor";
import type { EditorToolbarTarget } from "@/components/shared/tiptap-editor";
import {
  EDITOR_ROOT_ATTRIBUTE,
  TiptapFormattingToolbar,
} from "@/components/shared/tiptap-formatting-toolbar";
import { FieldError } from "@/components/ui/field";
import {
  FLASHCARD_SIDES,
  type FlashcardSide,
} from "@/features/flashcards/card-type";
import type { FlashcardFormValues } from "@/features/flashcards/validation";
import { emptyDocument } from "@/lib/editor/document";
import { cn } from "@/lib/utils";

const FlashcardFieldReview = dynamic(
  () =>
    import("@/components/flashcards/dialogs/flashcard-field-review").then(
      (module) => module.FlashcardFieldReview,
    ),
  { ssr: false },
);

const OcclusionField = dynamic(
  () =>
    import("@/components/flashcards/occlusion/occlusion-field").then(
      (module) => module.OcclusionField,
    ),
  { ssr: false },
);

type FlashcardEditorReview = ReturnType<typeof useActiveFlashcardEditor>;

interface FlashcardCardEditorProps {
  form: UseFormReturn<FlashcardFormValues>;
  idPrefix: string;
  review: FlashcardEditorReview;
  /** Disables Accept/Discard on AI suggestions while a save or upload runs. */
  reviewDisabled: boolean;
  /** Save-time error for the front that is not a schema error (duplicates). */
  frontError?: string | null;
  /** The highest question number a saved card ever had. */
  lastPart?: number;
  /** Changing it remounts both editors, e.g. after a create clears the form. */
  editorKey?: string | number;
  /** Height bounds for each face's editable area. */
  contentClassName?: string;
  /**
   * Where the toolbar sticks while a long card scrolls: under the page top bar
   * when the page scrolls, or at the top of a scrolling dialog/session region.
   */
  toolbarStickTo?: "page" | "container";
  onCtrlEnter?: () => void;
  onImageUploadPendingChange: (side: FlashcardSide, pending: boolean) => void;
}

const placeholders: Record<"basic" | "cloze", Record<FlashcardSide, string>> = {
  basic: { front: "Question or prompt", back: "Answer" },
  cloze: { front: "The capital of France is {{Paris}}", back: "" },
};

/**
 * The one flashcard editing surface, showing only what the card's type has:
 * Front over Back for a basic card, the text and its blanks for a cloze, or the
 * picture and its hidden areas. The detail page, the create dialog, and review
 * sessions all render this.
 *
 * @example <FlashcardCardEditor form={form} idPrefix="card" review={review} reviewDisabled={false} onImageUploadPendingChange={track} />
 */
export function FlashcardCardEditor(props: Readonly<FlashcardCardEditorProps>) {
  const type = useWatch({ control: props.form.control, name: "type" });
  return (
    <div
      {...{ [EDITOR_ROOT_ATTRIBUTE]: "" }}
      // overflow-clip, not hidden: hidden would make this the sticky toolbar's
      // scroll container and pin it to nothing.
      className="min-w-0 overflow-clip rounded-lg border bg-card transition-colors focus-within:border-ring"
    >
      {type === "image_occlusion" ? (
        <PictureField {...props} />
      ) : (
        <TextFields key={type} type={type} {...props} />
      )}
    </div>
  );
}

/** The card's text sides under one toolbar that follows the focused one. */
function TextFields({
  type,
  form,
  idPrefix,
  review,
  reviewDisabled,
  frontError,
  lastPart = 0,
  editorKey = 0,
  contentClassName = "min-h-20 max-h-none",
  toolbarStickTo = "container",
  onCtrlEnter,
  onImageUploadPendingChange,
}: Readonly<FlashcardCardEditorProps & { type: "basic" | "cloze" }>) {
  const [targets, setTargets] = useState<
    Partial<Record<FlashcardSide, EditorToolbarTarget>>
  >({});
  const [activeSide, setActiveSide] = useState<FlashcardSide>("front");
  const toolbarSide = targets[activeSide]
    ? activeSide
    : FLASHCARD_SIDES[type].find((side) => targets[side]);
  const toolbarTarget = toolbarSide ? targets[toolbarSide] : undefined;
  const cloze = type === "cloze";

  function trackTarget(
    side: FlashcardSide,
    target: EditorToolbarTarget | null,
  ) {
    setTargets((current) => ({ ...current, [side]: target ?? undefined }));
  }

  return (
    <>
      <div
        className={cn(
          "sticky z-raised bg-card",
          toolbarStickTo === "page" ? "top-14" : "top-0",
        )}
      >
        {toolbarTarget ? (
          <TiptapFormattingToolbar
            key={toolbarSide}
            editor={toolbarTarget.editor}
            imageUploadPending={toolbarTarget.imageUploadPending}
            cloze={cloze}
            onEditLink={toolbarTarget.onEditLink}
            onSelectImage={toolbarTarget.onSelectImage}
          />
        ) : (
          <div className="h-10.25 border-b" />
        )}
      </div>
      {FLASHCARD_SIDES[type].map((side) => (
        <Controller
          key={side}
          name={side}
          control={form.control}
          // The shared attachment limit reports on the last side, so front
          // edits must recheck it.
          rules={side === "front" ? { deps: "back" } : undefined}
          render={({ field, fieldState }) => {
            const id = `${idPrefix}-${side}`;
            const sideError = side === "front" ? frontError : null;
            const pending = review.pending?.fields[side];
            return (
              <FlashcardFace
                type={type}
                side={side}
                htmlFor={id}
                action={
                  side === "front" ? (
                    <SpeakFrontToggle form={form} idPrefix={idPrefix} />
                  ) : null
                }
              >
                {pending ? (
                  <FlashcardFieldReview
                    key={`${review.pending?.toolCallId}-${side}`}
                    field={side}
                    disabled={reviewDisabled}
                    proposal={pending}
                    onDecide={(accept) => review.decide?.(side, accept)}
                  />
                ) : (
                  <TiptapEditor
                    key={`${id}-${editorKey}`}
                    value={field.value ?? emptyDocument()}
                    onChange={field.onChange}
                    placeholder={placeholders[type][side]}
                    cloze={cloze ? { lastNumber: lastPart } : undefined}
                    id={id}
                    aria-invalid={fieldState.invalid || Boolean(sideError)}
                    imageUploadContext="flashcards"
                    contentClassName={cn("text-base", contentClassName)}
                    onCtrlEnter={onCtrlEnter}
                    onFocus={() => setActiveSide(side)}
                    onToolbarTargetChange={(target) =>
                      trackTarget(side, target)
                    }
                    onImageUploadPendingChange={(uploading) =>
                      onImageUploadPendingChange(side, uploading)
                    }
                  />
                )}
                <FaceError error={fieldState.error} fallback={sideError} />
              </FlashcardFace>
            );
          }}
        />
      ))}
    </>
  );
}

/** The picture of an image occlusion card, which is all it has. */
function PictureField({
  form,
  idPrefix,
  frontError,
  lastPart = 0,
  editorKey = 0,
  onCtrlEnter,
  onImageUploadPendingChange,
}: Readonly<FlashcardCardEditorProps>) {
  return (
    <Controller
      name="occlusion"
      control={form.control}
      render={({ field, fieldState }) => (
        <>
          <OcclusionField
            key={editorKey}
            id={`${idPrefix}-picture`}
            value={field.value}
            invalid={fieldState.invalid}
            lastPart={lastPart}
            onChange={(update) =>
              field.onChange(update(form.getValues("occlusion")))
            }
            onCtrlEnter={onCtrlEnter}
            onUploadPendingChange={(uploading) =>
              onImageUploadPendingChange("front", uploading)
            }
          />
          <div className="px-4 py-3 empty:hidden">
            <FaceError error={fieldState.error} fallback={frontError} />
          </div>
        </>
      )}
    />
  );
}

function FaceError({
  error,
  fallback,
}: Readonly<{ error?: FieldValidationError; fallback?: string | null }>) {
  if (error) return <FieldError errors={[error]} />;
  return fallback ? (
    <p className="text-destructive text-sm">{fallback}</p>
  ) : null;
}

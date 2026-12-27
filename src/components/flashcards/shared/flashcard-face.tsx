import type { ReactNode } from "react";
import type {
  FlashcardSide,
  FlashcardType,
} from "@/features/flashcards/card-type";
import { cn } from "@/lib/utils";

interface FlashcardFaceProps {
  type: FlashcardType;
  side: FlashcardSide;
  /** Labels an editable face; read-only faces get a heading instead. */
  htmlFor?: string;
  /** A control beside the face label, e.g. reading the front aloud. */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

// A card that answers in place has one face, named after what is on it.
const frontLabels: Record<FlashcardType, string> = {
  basic: "Front",
  cloze: "Text",
  image_occlusion: "Picture",
};

/**
 * One side of a flashcard surface. Review, the detail page, and the create
 * dialog all stack Front over a tinted Back so a card looks the same whether it
 * is being read or edited. Cloze and picture cards are a single face.
 *
 * @example <FlashcardFace type="basic" side="back"><TiptapRenderer content={back} /></FlashcardFace>
 */
export function FlashcardFace({
  type,
  side,
  htmlFor,
  action,
  className,
  children,
}: Readonly<FlashcardFaceProps>) {
  const label = side === "front" ? frontLabels[type] : "Back";
  const labelClassName = cn(
    "text-xs font-bold tracking-wider uppercase",
    side === "back" ? "text-primary" : "text-muted-foreground",
  );

  return (
    <section
      className={cn(
        "flex min-w-0 flex-col gap-2 p-4 sm:p-6",
        side === "back" && "border-t bg-secondary/50",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        {htmlFor ? (
          <label htmlFor={htmlFor} className={cn(labelClassName, "w-fit")}>
            {label}
          </label>
        ) : (
          <h3 className={labelClassName}>{label}</h3>
        )}
        {action}
      </div>
      {children}
    </section>
  );
}

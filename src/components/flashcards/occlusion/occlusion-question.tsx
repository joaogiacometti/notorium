"use client";

import { EyeIcon, EyeSlashIcon } from "@phosphor-icons/react/ssr";
import {
  boxStyle,
  OcclusionPicture,
} from "@/components/flashcards/occlusion/occlusion-picture";
import { Button } from "@/components/ui/button";
import type { ImageOcclusion } from "@/features/flashcards/image-occlusion";
import { cn } from "@/lib/utils";

interface OcclusionQuestionProps {
  occlusion: ImageOcclusion;
  /** The hidden area that is asked. */
  part: number;
  revealed: boolean;
  /** Lifts the covers of the other areas, from the reveal on. */
  showOthers: boolean;
}

/**
 * A picture asking for one hidden area. Its cover stands out and lifts on
 * reveal.
 *
 * @example <OcclusionQuestion occlusion={card.occlusion} part={card.part} revealed={false} showOthers={false} />
 */
export function OcclusionQuestion({
  occlusion,
  part,
  revealed,
  showOthers,
}: Readonly<OcclusionQuestionProps>) {
  const { image, areas, hideAll } = occlusion;
  const othersShown = !hideAll || (revealed && showOthers);
  return (
    <OcclusionPicture
      image={image}
      alt={
        revealed
          ? "Picture with the asked area shown"
          : "Picture with a hidden area"
      }
    >
      {areas.flatMap(({ part: areaPart, boxes }) => {
        const asked = areaPart === part;
        if (!asked && othersShown) return [];
        return boxes.map((box, index) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: an area's boxes have no other identity and never reorder during a review.
            key={`${areaPart}-${index}`}
            style={boxStyle(box)}
            className={cn(
              "absolute rounded-sm [container-type:size]",
              asked
                ? "z-raised outline-2 outline-primary"
                : "bg-muted outline-1 outline-muted-foreground",
            )}
          >
            {asked ? (
              <div
                aria-hidden={revealed}
                className={cn(
                  "flex size-full items-center justify-center overflow-hidden rounded-sm bg-primary px-0.5 text-center text-[clamp(0.625rem,55cqh,1.125rem)] leading-none font-bold text-primary-foreground motion-safe:transition-[opacity,transform] motion-safe:duration-200",
                  revealed && "opacity-0 motion-safe:-translate-y-1/2",
                )}
              >
                ?
              </div>
            ) : null}
          </div>
        ));
      })}
    </OcclusionPicture>
  );
}

/**
 * Shows or covers the areas that were hidden along with the asked one. Nothing
 * when there are none.
 *
 * @example <OtherAreasToggle occlusion={card.occlusion} shown={shown} onChange={setShown} />
 */
export function OtherAreasToggle({
  occlusion,
  shown,
  onChange,
}: Readonly<{
  occlusion: ImageOcclusion;
  shown: boolean;
  onChange: (shown: boolean) => void;
}>) {
  if (!occlusion.hideAll || occlusion.areas.length < 2) return null;
  const Icon = shown ? EyeSlashIcon : EyeIcon;
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      // Taller than the label beside it, which must not move the picture.
      className="-my-2 text-muted-foreground"
      onClick={() => onChange(!shown)}
    >
      <Icon aria-hidden />
      {shown ? "Cover the other areas" : "Show the other areas"}
    </Button>
  );
}

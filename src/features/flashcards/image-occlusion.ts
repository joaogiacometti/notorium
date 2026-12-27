import { z } from "zod";
import { LIMITS } from "@/lib/config/limits";
import { internalAttachmentPathname } from "@/lib/editor/document-content";

// Fractions of the picture survive every rounding step of a drag or a resize.
const EDGE_TOLERANCE = 1e-6;

/** A rectangle on a picture, in fractions of its width and height. */
const occlusionBoxSchema = z
  .object({
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    width: z.number().positive().max(1),
    height: z.number().positive().max(1),
  })
  .refine(
    (box) =>
      box.x + box.width <= 1 + EDGE_TOLERANCE &&
      box.y + box.height <= 1 + EDGE_TOLERANCE,
    "A hidden area must stay inside the picture.",
  );

export type OcclusionBox = z.infer<typeof occlusionBoxSchema>;

const occlusionAreaSchema = z.object({
  /** Which schedule asks this area; stable while the card is edited. */
  part: z.number().int().min(1).max(LIMITS.flashcardPartNumberMax),
  /** Boxes asked and revealed together. */
  boxes: z
    .array(occlusionBoxSchema)
    .min(1)
    .max(LIMITS.occlusionBoxesPerAreaMax),
});

/** One question on a picture: the boxes that hide its answer. */
export type OcclusionArea = z.infer<typeof occlusionAreaSchema>;

export const imageOcclusionSchema = z.object({
  image: z.object({
    // Only uploads: an outside image could change under its hidden areas.
    src: z.string().refine((src) => internalAttachmentPathname(src) !== null, {
      message: "Upload the picture again.",
    }),
    /** Natural size, so the picture keeps its place before it loads. */
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
  /**
   * Cover every area while one is asked. Off, the other answers stay readable
   * and give each other away, so their reviews fall on different days.
   */
  hideAll: z.boolean(),
  areas: z
    .array(occlusionAreaSchema)
    .max(LIMITS.flashcardPartsMax, {
      message: `A picture can hide at most ${LIMITS.flashcardPartsMax} areas.`,
    })
    .refine(
      (areas) => new Set(areas.map((area) => area.part)).size === areas.length,
      "Each hidden area needs its own number.",
    ),
});

/** The picture of an image occlusion card and what it hides. */
export type ImageOcclusion = z.infer<typeof imageOcclusionSchema>;

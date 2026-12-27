import type {
  ImageOcclusion,
  OcclusionArea,
} from "@/features/flashcards/image-occlusion";

/** A one-box area, a tenth of the picture tall, placed by its part. */
export function testArea(
  part: number,
  overrides: Partial<OcclusionArea> = {},
): OcclusionArea {
  return {
    part,
    boxes: [{ x: 0.1, y: part / 10, width: 0.2, height: 0.05 }],
    ...overrides,
  };
}

/** An uploaded picture hiding the given areas. */
export function testOcclusion(
  areas: OcclusionArea[],
  overrides: Partial<ImageOcclusion> = {},
): ImageOcclusion {
  return {
    image: {
      src: "/api/attachments/blob?pathname=notorium%2Fflashcards%2Fuser-1%2Fcell.webp",
      width: 800,
      height: 600,
    },
    hideAll: true,
    areas,
    ...overrides,
  };
}

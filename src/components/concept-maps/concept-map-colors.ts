import type { ConceptColor } from "@/features/concept-maps/contract";

/** Each color's name, and the class that sets it as `--tint`. */
export const CONCEPT_TINTS: Record<
  ConceptColor,
  { label: string; tint: string }
> = {
  iris: { label: "Purple", tint: "[--tint:var(--iris)]" },
  petal: { label: "Coral", tint: "[--tint:var(--petal)]" },
  sunshine: { label: "Yellow", tint: "[--tint:var(--sunshine)]" },
  leaf: { label: "Green", tint: "[--tint:var(--leaf)]" },
  honey: { label: "Orange", tint: "[--tint:var(--honey)]" },
};

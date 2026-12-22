import { z } from "zod";
import { LIMITS } from "@/lib/config/limits";
import { idSchema } from "@/lib/validations/schemas";

const coordinateSchema = z
  .number()
  .min(-LIMITS.conceptMapCoordinateMax)
  .max(LIMITS.conceptMapCoordinateMax);

/** Tints a concept can carry, named after the theme's illustration colors. */
export const CONCEPT_COLORS = [
  "iris",
  "petal",
  "sunshine",
  "leaf",
  "honey",
] as const;
export type ConceptColor = (typeof CONCEPT_COLORS)[number];

/** One idea on the map, with its box centered on x and y. */
const conceptSchema = z.strictObject({
  id: idSchema,
  text: z.string().trim().min(1).max(LIMITS.conceptTextMax),
  x: coordinateSchema,
  y: coordinateSchema,
  color: z.enum(CONCEPT_COLORS).optional(),
});

/** A directed link; its label reads between the two concepts ("causes"). */
const conceptLinkSchema = z.strictObject({
  id: idSchema,
  from: idSchema,
  to: idSchema,
  label: z.string().trim().max(LIMITS.conceptLinkLabelMax),
});

/**
 * A concept map as stored: ids are unique, and every link joins two different
 * concepts of the map, at most once in each direction.
 *
 * @example conceptMapContentSchema.parse({ concepts: [], links: [] });
 */
export const conceptMapContentSchema = z
  .strictObject({
    concepts: z.array(conceptSchema).max(LIMITS.conceptsPerMapMax),
    links: z.array(conceptLinkSchema).max(LIMITS.conceptLinksPerMapMax),
  })
  .superRefine(({ concepts, links }, context) => {
    const conceptIds = new Set(concepts.map((concept) => concept.id));
    if (conceptIds.size !== concepts.length) {
      context.addIssue({ code: "custom", message: "Repeated concept id" });
    }
    if (new Set(links.map((link) => link.id)).size !== links.length) {
      context.addIssue({ code: "custom", message: "Repeated link id" });
    }
    const joined = new Set<string>();
    for (const { from, to } of links) {
      if (from === to || !conceptIds.has(from) || !conceptIds.has(to)) {
        context.addIssue({
          code: "custom",
          message: "A link must join two concepts of the map",
        });
      }
      const pair = JSON.stringify([from, to]);
      if (joined.has(pair)) {
        context.addIssue({ code: "custom", message: "Repeated link" });
      }
      joined.add(pair);
    }
  });

export type ConceptMapContent = z.infer<typeof conceptMapContentSchema>;
export type Concept = ConceptMapContent["concepts"][number];
export type ConceptLink = ConceptMapContent["links"][number];

export function emptyConceptMap(): ConceptMapContent {
  return { concepts: [], links: [] };
}

/**
 * One link read as a sentence, given each concept's text by id.
 *
 * @example conceptLinkText(link, textById); // "Plants — need → Light"
 */
export function conceptLinkText(
  { from, to, label }: ConceptLink,
  textById: ReadonlyMap<string, string>,
): string {
  return [textById.get(from), label && `— ${label}`, "→", textById.get(to)]
    .filter(Boolean)
    .join(" ");
}

/**
 * The map as text: a line per link, then the concepts nothing links to.
 * Search indexes it and the assistant reads it.
 *
 * @example conceptMapText(content);
 */
export function conceptMapText({ concepts, links }: ConceptMapContent): string {
  const textById = new Map(concepts.map(({ id, text }) => [id, text]));
  const linkedIds = new Set(links.flatMap(({ from, to }) => [from, to]));
  return [
    ...links.map((link) => conceptLinkText(link, textById)),
    ...concepts.filter(({ id }) => !linkedIds.has(id)).map(({ text }) => text),
  ].join("\n");
}

import { randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db/index";
import { conceptMap } from "@/db/schema";
import type { ConceptMapContent } from "@/features/concept-maps/contract";

/**
 * Saves a map whose two concepts are joined by one labelled link.
 *
 * @example const saved = await createConceptMap(userId, folderId, "Weather", ["Rain", "causes", "Floods"]);
 */
export async function createConceptMap(
  userId: string,
  folderId: string,
  title: string,
  [from, label, to]: readonly [string, string, string],
) {
  const [first, second] = [randomUUID(), randomUUID()];
  const content: ConceptMapContent = {
    concepts: [
      { id: first, text: from, x: 0, y: 0 },
      { id: second, text: to, x: 0, y: 160 },
    ],
    links: [{ id: randomUUID(), from: first, to: second, label }],
  };
  const [created] = await getDb()
    .insert(conceptMap)
    .values({ userId, folderId, title, content })
    .returning({ id: conceptMap.id });
  return { id: created.id, content };
}

/** A user's stored maps, read directly rather than through the code under test. */
export async function listConceptMaps(userId: string) {
  return getDb()
    .select()
    .from(conceptMap)
    .where(eq(conceptMap.userId, userId))
    .orderBy(asc(conceptMap.id));
}

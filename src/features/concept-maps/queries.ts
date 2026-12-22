import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db/index";
import { conceptMap, folder } from "@/db/schema";
import type {
  ConceptMapEntity,
  ConceptMapListItem,
} from "@/features/concept-maps/types";

export async function getConceptMapsByFolderForUser(
  userId: string,
  folderId: string,
): Promise<ConceptMapListItem[]> {
  return getDb()
    .select({
      id: conceptMap.id,
      title: conceptMap.title,
      updatedAt: conceptMap.updatedAt,
      folderId: conceptMap.folderId,
    })
    .from(conceptMap)
    .innerJoin(folder, eq(conceptMap.folderId, folder.id))
    .where(
      and(
        eq(conceptMap.folderId, folderId),
        eq(conceptMap.userId, userId),
        eq(folder.userId, userId),
      ),
    )
    .orderBy(desc(conceptMap.updatedAt));
}

export async function getConceptMapByIdForUser(
  userId: string,
  conceptMapId: string,
): Promise<ConceptMapEntity | null> {
  const results = await getDb()
    .select({ conceptMap })
    .from(conceptMap)
    .innerJoin(folder, eq(conceptMap.folderId, folder.id))
    .where(
      and(
        eq(conceptMap.id, conceptMapId),
        eq(conceptMap.userId, userId),
        eq(folder.userId, userId),
      ),
    )
    .limit(1);

  return results[0]?.conceptMap ?? null;
}

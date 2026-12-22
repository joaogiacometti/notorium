import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/index";
import { conceptMap } from "@/db/schema";
import {
  conceptMapText,
  emptyConceptMap,
} from "@/features/concept-maps/contract";
import type {
  ConceptMapMutationResult,
  CreateConceptMapResult,
} from "@/features/concept-maps/types";
import type {
  CreateConceptMapForm,
  DeleteConceptMapForm,
  RenameConceptMapForm,
  SaveConceptMapForm,
} from "@/features/concept-maps/validation";
import {
  checkDocumentFolderCapacity,
  moveDocumentForUser,
} from "@/features/documents/move-target";
import { getDocumentFolderIdForUser } from "@/features/documents/queries";
import type {
  MoveDocumentMutationInput,
  MoveDocumentResult,
} from "@/features/documents/types";
import { actionError } from "@/lib/server/server-action-errors";

function ownedConceptMapFilter(userId: string, conceptMapId: string) {
  return and(eq(conceptMap.id, conceptMapId), eq(conceptMap.userId, userId));
}

function mutationResult(
  rows: ReadonlyArray<{ folderId: string }>,
): ConceptMapMutationResult {
  const row = rows[0];
  return row
    ? { success: true, folderId: row.folderId }
    : actionError("conceptMaps.notFound");
}

/** Creates an empty map. Concept maps have no per-folder limit. */
export async function createConceptMapForUser(
  userId: string,
  data: CreateConceptMapForm,
): Promise<CreateConceptMapResult> {
  const folderError = await checkDocumentFolderCapacity(userId, data.folderId);
  if (folderError) {
    return folderError;
  }

  const conceptMapId = crypto.randomUUID();
  await getDb()
    .insert(conceptMap)
    .values({ id: conceptMapId, ...data, content: emptyConceptMap(), userId });

  return { success: true, conceptMapId, folderId: data.folderId };
}

export async function renameConceptMapForUser(
  userId: string,
  data: RenameConceptMapForm,
): Promise<ConceptMapMutationResult> {
  return mutationResult(
    await getDb()
      .update(conceptMap)
      .set({ title: data.title })
      .where(ownedConceptMapFilter(userId, data.id))
      .returning({ folderId: conceptMap.folderId }),
  );
}

/** Saves the open map's drawing, with the text search reads. */
export async function saveConceptMapForUser(
  userId: string,
  data: SaveConceptMapForm,
): Promise<ConceptMapMutationResult> {
  return mutationResult(
    await getDb()
      .update(conceptMap)
      .set({
        content: data.content,
        contentText: conceptMapText(data.content),
      })
      .where(ownedConceptMapFilter(userId, data.id))
      .returning({ folderId: conceptMap.folderId }),
  );
}

export async function deleteConceptMapForUser(
  userId: string,
  data: DeleteConceptMapForm,
): Promise<ConceptMapMutationResult> {
  return mutationResult(
    await getDb()
      .delete(conceptMap)
      .where(ownedConceptMapFilter(userId, data.id))
      .returning({ folderId: conceptMap.folderId }),
  );
}

/** Reparents a concept map to another folder (tree drag-and-drop). */
export function moveConceptMapForUser(
  userId: string,
  data: MoveDocumentMutationInput,
): Promise<MoveDocumentResult> {
  return moveDocumentForUser(userId, data, {
    findFolderId: (ownerId, id) =>
      getDocumentFolderIdForUser(ownerId, { kind: "map", id }),
    notFoundCode: "conceptMaps.notFound",
    reparent: async (ownerId, id, folderId) => {
      await getDb()
        .update(conceptMap)
        .set({ folderId })
        .where(ownedConceptMapFilter(ownerId, id));
    },
  });
}

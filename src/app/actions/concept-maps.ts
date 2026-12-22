"use server";

import {
  createConceptMapForUser,
  deleteConceptMapForUser,
  renameConceptMapForUser,
  saveConceptMapForUser,
} from "@/features/concept-maps/mutations";
import type {
  ConceptMapMutationResult,
  CreateConceptMapResult,
} from "@/features/concept-maps/types";
import {
  type CreateConceptMapForm,
  createConceptMapSchema,
  type DeleteConceptMapForm,
  deleteConceptMapSchema,
  type RenameConceptMapForm,
  renameConceptMapSchema,
  type SaveConceptMapForm,
  saveConceptMapSchema,
} from "@/features/concept-maps/validation";
import { runValidatedUserAction } from "@/lib/server/action-runner";
import {
  revalidateAppShell,
  revalidateDocumentPage,
} from "@/lib/server/revalidate-views";

export async function createConceptMap(
  data: CreateConceptMapForm,
): Promise<CreateConceptMapResult> {
  const result = await runValidatedUserAction(
    "conceptMaps.createConceptMap",
    createConceptMapSchema,
    data,
    "conceptMaps.invalidData",
    (userId, parsedData) => createConceptMapForUser(userId, parsedData),
  );

  if (result.success) {
    revalidateAppShell();
  }

  return result;
}

export async function renameConceptMap(
  data: RenameConceptMapForm,
): Promise<ConceptMapMutationResult> {
  const result = await runValidatedUserAction(
    "conceptMaps.renameConceptMap",
    renameConceptMapSchema,
    data,
    "conceptMaps.invalidData",
    (userId, parsedData) => renameConceptMapForUser(userId, parsedData),
  );

  if (result.success) {
    revalidateAppShell();
  }

  return result;
}

/** Autosaves the open map's drawing. */
export async function saveConceptMap(
  data: SaveConceptMapForm,
): Promise<ConceptMapMutationResult> {
  const result = await runValidatedUserAction(
    "conceptMaps.saveConceptMap",
    saveConceptMapSchema,
    data,
    "conceptMaps.invalidData",
    (userId, parsedData) => saveConceptMapForUser(userId, parsedData),
  );

  if (result.success) {
    revalidateDocumentPage("map", result.folderId, data.id);
  }

  return result;
}

export async function deleteConceptMap(
  data: DeleteConceptMapForm,
): Promise<ConceptMapMutationResult> {
  const result = await runValidatedUserAction(
    "conceptMaps.deleteConceptMap",
    deleteConceptMapSchema,
    data,
    "conceptMaps.invalidData",
    (userId, parsedData) => deleteConceptMapForUser(userId, parsedData),
  );

  if (result.success) {
    revalidateAppShell();
  }

  return result;
}

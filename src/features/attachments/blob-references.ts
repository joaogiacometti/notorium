import "server-only";

import { getDb } from "@/db/index";
import { file, flashcard, note } from "@/db/schema";
import { flashcardImageSources } from "@/features/flashcards/parts";
import {
  documentImageSources,
  internalAttachmentPathnames,
} from "@/lib/editor/document-content";

async function collectNotePathnames(): Promise<string[]> {
  const rows = await getDb().select({ content: note.content }).from(note);

  return internalAttachmentPathnames(
    rows.flatMap((row) => documentImageSources(row.content)),
  );
}

async function collectFlashcardPathnames(): Promise<string[]> {
  const rows = await getDb()
    .select({
      front: flashcard.front,
      back: flashcard.back,
      occlusion: flashcard.occlusion,
    })
    .from(flashcard);

  return internalAttachmentPathnames(rows.flatMap(flashcardImageSources));
}

async function collectFilePathnames(): Promise<string[]> {
  const rows = await getDb()
    .select({ blobPathname: file.blobPathname })
    .from(file);

  return rows.map((row) => row.blobPathname);
}

/**
 * Collect every blob pathname referenced by live database rows across all
 * features that store media (notes, flashcards, and files). The
 * orphan GC sweep treats any stored blob absent from this set as unreferenced.
 * Returning a complete set is safety-critical: a missing reference type would
 * cause the sweep to delete in-use blobs.
 *
 * @example
 * const referenced = await collectAllReferencedPathnames();
 * const isOrphan = !referenced.has(blob.pathname);
 */
export async function collectAllReferencedPathnames(): Promise<Set<string>> {
  const groups = await Promise.all([
    collectNotePathnames(),
    collectFlashcardPathnames(),
    collectFilePathnames(),
  ]);

  return new Set(groups.flat());
}

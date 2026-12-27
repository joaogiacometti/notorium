import { and, count, eq, sql } from "drizzle-orm";
import { getDb } from "@/db/index";
import {
  conceptMap,
  file,
  flashcard,
  flashcardSchedule,
  folder,
  note,
  quiz,
} from "@/db/schema";
import {
  buildDueAtFilter,
  newFlashcardFilter,
  scheduledFlashcard,
} from "@/features/flashcard-review/due-filter";
import { getNewCardAllowanceForToday } from "@/features/flashcard-review/new-card-limit";
import type { FolderTree, FolderTreeNode } from "@/features/folders/types";

/**
 * The user's folders as a name-sorted tree for the app-shell sidebar, with
 * `::` paths and document/due-card counts rolled up from each subtree. Due new
 * cards are capped per subtree at today's remaining new-card allowance, so a
 * badge matches what a review session of that folder would show. The total
 * caps them once across all folders, matching a review of everything.
 *
 * @example
 * const { roots } = await getFolderTreeForUser(userId, "UTC");
 * roots[0]?.children[0]?.path; // "Math::Calculus"
 */
export async function getFolderTreeForUser(
  userId: string,
  timeZone: string,
): Promise<FolderTree> {
  const now = new Date();
  const allFolders = await getDb()
    .select()
    .from(folder)
    .where(eq(folder.userId, userId))
    .orderBy(folder.name);

  const [documentCounts, dueFlashcardCounts, newCardAllowance] =
    await Promise.all([
      getDocumentCountsByFolder(userId),
      getDueFlashcardCountsByFolder(userId, now, timeZone),
      getNewCardAllowanceForToday(userId, now, timeZone),
    ]);

  const nodeMap = new Map<string, FolderTreeNode>();

  for (const s of allFolders) {
    nodeMap.set(s.id, {
      ...s,
      documentCount: documentCounts.get(s.id) ?? 0,
      dueFlashcardCount: 0,
      children: [],
      path: "",
    });
  }

  function buildPath(nodeId: string): string {
    const node = nodeMap.get(nodeId);
    if (!node) {
      return "";
    }
    if (!node.parentFolderId) {
      return node.name;
    }
    const parentPath = buildPath(node.parentFolderId);
    return parentPath ? `${parentPath}::${node.name}` : node.name;
  }

  const roots: FolderTreeNode[] = [];

  for (const node of nodeMap.values()) {
    node.path = buildPath(node.id);
    if (node.parentFolderId) {
      const parent = nodeMap.get(node.parentFolderId);
      if (parent) {
        parent.children.push(node);
      }
    } else {
      roots.push(node);
    }
  }

  // Roll up document and due-card counts so a collapsed parent reflects its
  // whole subtree (e.g. the sidebar review badge counts descendant cards too).
  // Started and new cards roll up separately; the cap applies to the subtree.
  function applySubtreeCounts(node: FolderTreeNode): {
    documents: number;
    dueStarted: number;
    dueNew: number;
  } {
    const direct = dueFlashcardCounts.get(node.id);
    let dueStarted = direct?.started ?? 0;
    let dueNew = direct?.new ?? 0;
    for (const childNode of node.children) {
      const childTotals = applySubtreeCounts(childNode);
      node.documentCount += childTotals.documents;
      dueStarted += childTotals.dueStarted;
      dueNew += childTotals.dueNew;
    }
    node.dueFlashcardCount = dueStarted + Math.min(dueNew, newCardAllowance);
    return { documents: node.documentCount, dueStarted, dueNew };
  }

  let dueStarted = 0;
  let dueNew = 0;
  for (const rootNode of roots) {
    const totals = applySubtreeCounts(rootNode);
    dueStarted += totals.dueStarted;
    dueNew += totals.dueNew;
  }

  return {
    roots,
    dueFlashcardCount: dueStarted + Math.min(dueNew, newCardAllowance),
  };
}

/**
 * Direct (non-rolled-up) note, file, quiz, and concept map counts keyed by folder id. Used
 * to seed {@link getFolderTreeForUser} before subtree counts are accumulated.
 */
async function getDocumentCountsByFolder(
  userId: string,
): Promise<Map<string, number>> {
  const [noteCounts, fileCounts, quizCounts, mapCounts] = await Promise.all([
    getDb()
      .select({ folderId: note.folderId, count: count() })
      .from(note)
      .where(eq(note.userId, userId))
      .groupBy(note.folderId),
    getDb()
      .select({ folderId: file.folderId, count: count() })
      .from(file)
      .where(eq(file.userId, userId))
      .groupBy(file.folderId),
    getDb()
      .select({ folderId: quiz.folderId, count: count() })
      .from(quiz)
      .where(eq(quiz.userId, userId))
      .groupBy(quiz.folderId),
    getDb()
      .select({ folderId: conceptMap.folderId, count: count() })
      .from(conceptMap)
      .where(eq(conceptMap.userId, userId))
      .groupBy(conceptMap.folderId),
  ]);

  const counts = new Map<string, number>();
  for (const row of [
    ...noteCounts,
    ...fileCounts,
    ...quizCounts,
    ...mapCounts,
  ]) {
    counts.set(row.folderId, (counts.get(row.folderId) ?? 0) + row.count);
  }
  return counts;
}

/**
 * Direct (non-rolled-up) counts of started and new cards due at `now`, keyed by
 * folder id. Seeds the sidebar review indicator in {@link getFolderTreeForUser};
 * subtree totals and the new-card cap are applied there. Uses the review
 * queue's due rule so the badge matches what a review session shows. Cards
 * with a null folder (mid-migration) are skipped.
 */
async function getDueFlashcardCountsByFolder(
  userId: string,
  now: Date,
  timeZone: string,
): Promise<Map<string, { started: number; new: number }>> {
  const rows = await getDb()
    .select({
      folderId: flashcard.folderId,
      total: count(),
      new: sql<number>`count(*) filter (where ${newFlashcardFilter()})`.mapWith(
        Number,
      ),
    })
    .from(flashcardSchedule)
    .innerJoin(flashcard, scheduledFlashcard())
    .where(
      and(
        eq(flashcardSchedule.userId, userId),
        buildDueAtFilter(now, timeZone),
      ),
    )
    .groupBy(flashcard.folderId);

  const counts = new Map<string, { started: number; new: number }>();
  for (const row of rows) {
    if (row.folderId) {
      counts.set(row.folderId, { started: row.total - row.new, new: row.new });
    }
  }
  return counts;
}

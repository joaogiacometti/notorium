"use client";

import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { markFolderBusy } from "@/components/folders/tree/folder-busy-store";
import { requestQuizGeneration } from "@/components/quizzes/request-quiz-generation";
import type { GenerateQuizRequest } from "@/features/quizzes/validation";
import { invalidateDocumentViews } from "@/lib/client-cache/invalidation";
import { getDocumentDetailHref } from "@/lib/navigation/detail-page-back-link";
import { resolveActionErrorMessage } from "@/lib/server/server-action-errors";

interface QuizGenerationEnv {
  queryClient: QueryClient;
  /** Refreshes server-rendered views, like the tree's document counts. */
  refresh: () => void;
  /** Opens the saved quiz; pass a guarded push so it asks before leaving work. */
  open: (href: string) => void;
}

/**
 * Generates a quiz in the background: the folder shows a spinner until it is
 * saved, then a toast opens it. A failure toasts the reason, with a retry of
 * the same choices when retrying can help. Leaving the page keeps it running.
 *
 * @example
 * startQuizGeneration(request, { queryClient, refresh: router.refresh, open: guardedRouter.push });
 */
export function startQuizGeneration(
  request: GenerateQuizRequest,
  env: QuizGenerationEnv,
): Promise<void> {
  const release = markFolderBusy(request.folderId, "Generating a quiz");
  return requestQuizGeneration(request)
    .then(async (result) => {
      if (!result.success) {
        // A dropped connection may hide a quiz the server still saved, so
        // only a reported model failure offers the same request again.
        if (result.errorCode === "common.generic") {
          await invalidateDocumentViews(env.queryClient, [request.folderId]);
          env.refresh();
        }
        toast.error(resolveActionErrorMessage(result), {
          action:
            result.errorCode === "quizzes.generationFailed"
              ? {
                  label: "Try again",
                  onClick: () => void startQuizGeneration(request, env),
                }
              : undefined,
        });
        return;
      }
      await invalidateDocumentViews(env.queryClient, [result.folderId]);
      env.refresh();
      const href = getDocumentDetailHref({
        kind: "quiz",
        folderId: result.folderId,
        id: result.quizId,
      });
      toast.success("Quiz ready", {
        action: {
          label: "Open",
          onClick: () => env.open(href),
        },
      });
    })
    .finally(release);
}

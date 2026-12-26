"use client";

import { ClipboardTextIcon } from "@phosphor-icons/react/ssr";
import { useQueryClient } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { useState } from "react";
import { toast } from "sonner";
import { saveConceptMap } from "@/app/actions/concept-maps";
import { AssistantSurfaceHost } from "@/components/assistant/assistant-surface-host";
import { useAssistantWorkspace } from "@/components/assistant/assistant-workspace-context";
import { buildConceptMapContext } from "@/components/assistant/study-context-content";
import { useStudyContext } from "@/components/assistant/use-study-context";
import { ConceptMapCanvasSkeleton } from "@/components/concept-maps/concept-map-canvas-skeleton";
import { DocumentAutosaveFeedback } from "@/components/documents/document-autosave-feedback";
import { DocumentDetailActions } from "@/components/documents/document-detail-actions";
import { ZenModeToggle } from "@/components/documents/zen-mode-toggle";
import { ZenTopBar } from "@/components/documents/zen-top-bar";
import { PageTopBar } from "@/components/shared/page-top-bar";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { conceptMapText } from "@/features/concept-maps/contract";
import type { ConceptMapEntity } from "@/features/concept-maps/types";
import { invalidateDocumentViews } from "@/lib/client-cache/invalidation";
import { useDocumentAutosave } from "@/lib/editor/use-document-autosave";
import { useZenMode } from "@/lib/editor/use-zen-mode";
import { resolveActionErrorMessage } from "@/lib/server/server-action-errors";
import { cn } from "@/lib/utils";

const ConceptMapEditor = dynamic(
  () =>
    import("@/components/concept-maps/concept-map-editor").then(
      (m) => m.ConceptMapEditor,
    ),
  { ssr: false, loading: ConceptMapCanvasSkeleton },
);

interface ConceptMapDetailProps {
  conceptMap: Pick<ConceptMapEntity, "id" | "folderId" | "title" | "content">;
  folderPath: string;
}

/**
 * A concept map's page: a canvas that fills the screen and saves itself, under
 * a top bar with the map's title and its menu.
 *
 * @example <ConceptMapDetail key={map.id} conceptMap={map} folderPath="Biology::Cells" />
 */
export function ConceptMapDetail({
  conceptMap,
  folderPath,
}: Readonly<ConceptMapDetailProps>) {
  const { id, folderId, title } = conceptMap;
  const queryClient = useQueryClient();
  const { isZenMode, toggleZenMode } = useZenMode();
  const assistantWorkspace = useAssistantWorkspace();
  // Saving refreshes the page, but what is open stays the source of truth.
  const [initialContent] = useState(conceptMap.content);
  const [content, setContent] = useState(initialContent);
  useStudyContext(buildConceptMapContext(title, folderPath, content));

  const autosave = useDocumentAutosave({
    documentId: id,
    initialValue: initialContent,
    value: content,
    persist: async (value) => {
      const result = await saveConceptMap({ id, content: value });
      if (!result.success) {
        toast.error(resolveActionErrorMessage(result));
        return "failed";
      }
      await invalidateDocumentViews(queryClient, [folderId]);
      return "saved";
    },
    onError: () => toast.error("Couldn't save the concept map"),
  });

  async function copyMap() {
    try {
      await navigator.clipboard.writeText(conceptMapText(content));
      toast.success("Concept map copied.");
    } catch {
      toast.error("Could not copy concept map.");
    }
  }

  const parentLabel = folderPath.split("::").at(-1);
  const actions = (
    <>
      <DocumentAutosaveFeedback {...autosave} />
      <ZenModeToggle
        isZenMode={isZenMode}
        onToggle={toggleZenMode}
        className="size-9"
      />
      <DocumentDetailActions kind="map" document={{ id, folderId, title }}>
        <DropdownMenuItem onClick={() => void copyMap()}>
          <ClipboardTextIcon aria-hidden />
          Copy as plain text
        </DropdownMenuItem>
      </DocumentDetailActions>
    </>
  );
  return (
    <>
      {isZenMode ? null : (
        <PageTopBar
          breadcrumb={{
            parent: parentLabel
              ? { label: parentLabel, icon: "folder" }
              : undefined,
            current: { label: title },
          }}
          actions={actions}
        />
      )}
      <div
        className={cn(
          "flex flex-col",
          isZenMode
            ? "fixed inset-0 z-immersive bg-background"
            : "h-[calc(100dvh-3.5rem)]",
          isZenMode && assistantWorkspace?.open && "lg:pr-96",
        )}
      >
        {isZenMode ? (
          <>
            <AssistantSurfaceHost />
            <ZenTopBar title={title} actions={actions} />
          </>
        ) : null}
        <div className="min-h-0 flex-1">
          <ConceptMapEditor
            initialContent={initialContent}
            onChange={setContent}
          />
        </div>
      </div>
    </>
  );
}

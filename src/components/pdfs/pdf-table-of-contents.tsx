"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";
import { resolvePdfContentsPage } from "@/components/pdfs/pdf-contents-destination";
import {
  type ContentsEntry,
  ContentsNote,
  ContentsTree,
  useDismissContents,
} from "@/components/reader/contents-tree";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

interface PdfContentsItem {
  title: string;
  dest: unknown;
  count?: number;
  items: PdfContentsItem[];
}

type PdfContentsItems = PdfContentsItem[];
type PdfContentsLoad =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; items: PdfContentsItems };

interface PdfTableOfContentsProps {
  pdfDocument: Pick<
    PDFDocumentProxy,
    "numPages" | "getDestination" | "getPageIndex"
  > & {
    getOutline: () => Promise<PdfContentsItems | null>;
  };
  onNavigate: (page: number) => void;
}

export function PdfTableOfContents({
  pdfDocument,
  onNavigate,
}: Readonly<PdfTableOfContentsProps>) {
  const [attempt, setAttempt] = useState(0);
  return (
    <PdfContentsBody
      key={attempt}
      pdfDocument={pdfDocument}
      onNavigate={onNavigate}
      onRetry={() => setAttempt((value) => value + 1)}
    />
  );
}

interface PdfContentsBodyProps extends PdfTableOfContentsProps {
  onRetry: () => void;
}

function PdfContentsBody({
  pdfDocument,
  onNavigate,
  onRetry,
}: Readonly<PdfContentsBodyProps>) {
  const [contents, setContents] = useState<PdfContentsLoad>({
    status: "loading",
  });
  const [pendingDestination, setPendingDestination] = useState<unknown>(null);
  const [navigationFailed, setNavigationFailed] = useState(false);
  const requestGenerationRef = useRef<symbol | null>(null);
  const dismiss = useDismissContents();
  const navigating = pendingDestination !== null;

  useEffect(() => {
    const generation = Symbol("pdf-contents-request");
    requestGenerationRef.current = generation;
    setContents({ status: "loading" });
    setPendingDestination(null);
    setNavigationFailed(false);
    pdfDocument.getOutline().then(
      (items) => {
        if (requestGenerationRef.current === generation)
          setContents({ status: "ready", items: items ?? [] });
      },
      () => {
        if (requestGenerationRef.current === generation)
          setContents({ status: "failed" });
      },
    );
    return () => {
      requestGenerationRef.current = null;
    };
  }, [pdfDocument]);

  async function navigateToContents(destination: unknown): Promise<void> {
    const generation = requestGenerationRef.current;
    if (!generation || navigating) return;
    setPendingDestination(destination);
    setNavigationFailed(false);
    try {
      const page = await resolvePdfContentsPage(pdfDocument, destination);
      if (requestGenerationRef.current === generation) {
        onNavigate(page);
        dismiss();
      }
    } catch {
      if (requestGenerationRef.current === generation)
        setNavigationFailed(true);
    } finally {
      if (requestGenerationRef.current === generation)
        setPendingDestination(null);
    }
  }

  return (
    <>
      {contents.status === "loading" && (
        <div role="status" className="space-y-2.5 px-4 py-3">
          <span className="sr-only">Loading table of contents</span>
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="ml-3 h-4 w-2/3" />
          <Skeleton className="ml-3 h-4 w-1/2" />
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="ml-3 h-4 w-3/5" />
        </div>
      )}
      {contents.status === "failed" && (
        <ContentsNote
          role="alert"
          action={
            <Button variant="ghost" size="sm" onClick={onRetry}>
              Retry
            </Button>
          }
        >
          Couldn't load the table of contents.
        </ContentsNote>
      )}
      {contents.status === "ready" && contents.items.length === 0 && (
        <ContentsNote>This PDF has no embedded table of contents.</ContentsNote>
      )}
      {contents.status === "ready" && contents.items.length > 0 && (
        <ContentsTree
          items={toContentsEntries(contents.items)}
          pendingTarget={pendingDestination}
          onSelect={(destination) => void navigateToContents(destination)}
        />
      )}
      {navigationFailed && (
        <ContentsNote role="alert">
          Couldn't open this section. Try another entry or use the page
          controls.
        </ContentsNote>
      )}
    </>
  );
}

function toContentsEntries(items: PdfContentsItems): ContentsEntry<unknown>[] {
  return items.map((item) => ({
    title: item.title,
    target: item.dest ? item.dest : null,
    items: toContentsEntries(item.items),
    // pdf.js marks sections the document opens collapsed with a negative count.
    expanded: (item.count ?? 0) >= 0,
  }));
}

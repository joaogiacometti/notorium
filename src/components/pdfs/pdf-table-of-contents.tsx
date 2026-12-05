"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";
import { resolvePdfContentsPage } from "@/components/pdfs/pdf-contents-destination";
import {
  type ContentsEntry,
  ContentsPanel,
  ContentsTree,
} from "@/components/reader/contents-tree";
import { Button } from "@/components/ui/button";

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
    <ContentsPanel id="pdf-table-of-contents">
      <PdfContentsBody
        key={attempt}
        pdfDocument={pdfDocument}
        onNavigate={onNavigate}
        onRetry={() => setAttempt((value) => value + 1)}
      />
    </ContentsPanel>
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
      if (requestGenerationRef.current === generation) onNavigate(page);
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
        <p role="status" className="text-sm text-muted-foreground">
          Loading table of contents…
        </p>
      )}
      {contents.status === "failed" && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-sm text-muted-foreground">
            Couldn't load the table of contents.
          </p>
          <Button variant="ghost" size="sm" onClick={onRetry}>
            Retry
          </Button>
        </div>
      )}
      {contents.status === "ready" && contents.items.length === 0 && (
        <p className="text-sm text-muted-foreground">
          This PDF has no embedded table of contents.
        </p>
      )}
      {contents.status === "ready" && contents.items.length > 0 && (
        <ContentsTree
          items={toContentsEntries(contents.items)}
          pendingTarget={pendingDestination}
          onSelect={(destination) => void navigateToContents(destination)}
        />
      )}
      {navigationFailed && (
        <p role="alert" className="text-sm text-muted-foreground">
          Couldn't open this section. Try another entry or use the page
          controls.
        </p>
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

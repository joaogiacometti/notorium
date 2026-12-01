"use client";

import Image from "@tiptap/extension-image";
import {
  NodeViewWrapper,
  type ReactNodeViewProps,
  ReactNodeViewRenderer,
} from "@tiptap/react";
import { ImageOff, Loader2 } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

type ImageStatus = "loading" | "loaded" | "failed";

interface ImageAttributes {
  src: string | null;
  alt: string | null;
  title: string | null;
  width: number | string | null;
  height: number | string | null;
}

/**
 * The shared image node for read-only documents. A bare image takes no space
 * until it downloads, so a card whose image is still on the way reads as a
 * card without one; this view holds the image's place while it loads and
 * offers a retry when it fails.
 *
 * @example buildDocumentExtensions({ image: StatusImage })
 */
export const StatusImage = Image.extend({
  addNodeView() {
    return ReactNodeViewRenderer(StatusImageView);
  },
});

function StatusImageView({ node }: ReactNodeViewProps) {
  const [attempt, setAttempt] = useState(0);
  const attrs = node.attrs as ImageAttributes;
  return (
    <NodeViewWrapper>
      <StatusImageAttempt
        // A new source or a retry starts a fresh request with a fresh status.
        key={`${attrs.src}#${attempt}`}
        attrs={attrs}
        onRetry={() => setAttempt((count) => count + 1)}
      />
    </NodeViewWrapper>
  );
}

interface StatusImageAttemptProps {
  attrs: ImageAttributes;
  onRetry: () => void;
}

function StatusImageAttempt({
  attrs,
  onRetry,
}: Readonly<StatusImageAttemptProps>) {
  const src = attrs.src || undefined;
  const [status, setStatus] = useState<ImageStatus>(src ? "loading" : "failed");
  const imageRef = useRef<HTMLImageElement>(null);
  // A preloaded or already seen image is complete before its load event
  // fires; showing it before paint avoids flashing the placeholder.
  useLayoutEffect(() => {
    const image = imageRef.current;
    if (image?.complete && image.naturalWidth > 0) setStatus("loaded");
  }, []);

  return (
    <>
      {/* biome-ignore lint/performance/noImgElement: document images have no known size, are already WebP-optimized at upload, and sit behind session auth that next/image's optimizer fetch would not carry. */}
      <img
        ref={imageRef}
        src={src}
        alt={attrs.alt ?? undefined}
        title={attrs.title ?? undefined}
        width={attrs.width ?? undefined}
        height={attrs.height ?? undefined}
        hidden={status !== "loaded"}
        onLoad={() => setStatus("loaded")}
        onError={() => setStatus("failed")}
      />
      {status === "loaded" ? null : (
        <div
          role="status"
          className="flex h-40 w-full flex-col items-center justify-center gap-2 rounded-md border border-border bg-muted/30 px-4 text-center text-sm text-muted-foreground"
        >
          {status === "loading" ? (
            <>
              <Loader2 aria-hidden="true" className="size-5 animate-spin" />
              Loading image…
            </>
          ) : (
            <>
              <ImageOff aria-hidden="true" className="size-5" />
              <span>Couldn't load this image.</span>
              {/* Without a source there is nothing to request again. */}
              {src ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onRetry}
                >
                  Retry
                </Button>
              ) : null}
            </>
          )}
        </div>
      )}
    </>
  );
}

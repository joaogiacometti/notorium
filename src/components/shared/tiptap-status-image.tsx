"use client";

import Image from "@tiptap/extension-image";
import {
  NodeViewWrapper,
  type ReactNodeViewProps,
  ReactNodeViewRenderer,
} from "@tiptap/react";
import { useState } from "react";
import {
  ImageLoadError,
  useImageStatus,
} from "@/components/shared/image-status";
import { Skeleton } from "@/components/ui/skeleton";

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
  const { status, imageProps } = useImageStatus(attrs.src || undefined);

  return (
    <>
      {/* biome-ignore lint/performance/noImgElement: document images have no known size, are already WebP-optimized at upload, and sit behind session auth that next/image's optimizer fetch would not carry. */}
      <img
        {...imageProps}
        alt={attrs.alt ?? undefined}
        title={attrs.title ?? undefined}
        width={attrs.width ?? undefined}
        height={attrs.height ?? undefined}
        hidden={status !== "loaded"}
      />
      {status === "loaded" ? null : status === "loading" ? (
        <div role="status" className="w-full">
          <span className="sr-only">Loading image</span>
          <Skeleton className="h-40 w-full rounded-md" />
        </div>
      ) : (
        <ImageLoadError
          className="h-40"
          onRetry={imageProps.src ? onRetry : undefined}
        >
          Couldn't load this image.
        </ImageLoadError>
      )}
    </>
  );
}

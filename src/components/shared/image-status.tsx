"use client";

import { ImageBrokenIcon } from "@phosphor-icons/react/ssr";
import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ImageStatus = "loading" | "loaded" | "failed";

/**
 * Follows one image request. Spread `imageProps` on the `<img>`, and key the
 * component on the source and the attempt, so a retry starts over.
 *
 * @example const { status, imageProps } = useImageStatus(src);
 */
export function useImageStatus(src: string | undefined) {
  const [status, setStatus] = useState<ImageStatus>(src ? "loading" : "failed");
  const ref = useRef<HTMLImageElement>(null);
  // A preloaded or already seen image is complete before its load event
  // fires; showing it before paint avoids flashing the placeholder.
  useLayoutEffect(() => {
    const image = ref.current;
    if (image?.complete && image.naturalWidth > 0) setStatus("loaded");
  }, []);
  return {
    status,
    imageProps: {
      ref,
      src,
      onLoad: () => setStatus("loaded"),
      onError: () => setStatus("failed"),
    },
  };
}

/**
 * Stands in for an image that could not load.
 *
 * @example <ImageLoadError className="h-40" onRetry={retry}>Couldn't load this image.</ImageLoadError>
 */
export function ImageLoadError({
  className,
  onRetry,
  children,
}: Readonly<{
  className: string;
  /** Left out when there is nothing to request again. */
  onRetry?: () => void;
  children: string;
}>) {
  return (
    <div
      role="status"
      className={cn(
        "flex w-full flex-col items-center justify-center gap-2 rounded-md border bg-muted/30 px-4 text-center text-sm text-muted-foreground",
        className,
      )}
    >
      <ImageBrokenIcon aria-hidden className="size-5" />
      <span>{children}</span>
      {onRetry ? (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          Retry
        </Button>
      ) : null}
    </div>
  );
}

"use client";

import { type CSSProperties, type ReactNode, useState } from "react";
import {
  ImageLoadError,
  useImageStatus,
} from "@/components/shared/image-status";
import { Skeleton } from "@/components/ui/skeleton";
import type {
  ImageOcclusion,
  OcclusionBox,
} from "@/features/flashcards/image-occlusion";
import { cn } from "@/lib/utils";

// Small pictures grow to this, so their labels stay readable and easy to tap.
const MIN_DISPLAY_WIDTH = 320;

/**
 * Where a box sits over its picture.
 *
 * @example <div className="absolute" style={boxStyle(box)} />
 */
export function boxStyle(box: OcclusionBox): CSSProperties {
  return {
    left: `${box.x * 100}%`,
    top: `${box.y * 100}%`,
    width: `${box.width * 100}%`,
    height: `${box.height * 100}%`,
  };
}

interface OcclusionPictureProps {
  image: ImageOcclusion["image"];
  alt: string;
  /** A CSS width; by default the whole picture fits the screen. */
  width?: string;
  /** What lies over the picture. Hidden when the picture fails to load. */
  children: ReactNode;
}

/**
 * A picture with boxes over it. It takes its place before it loads, and a
 * failure offers a retry.
 *
 * @example <OcclusionPicture image={occlusion.image} alt="Picture with hidden areas">{covers}</OcclusionPicture>
 */
export function OcclusionPicture({
  image,
  alt,
  width = screenWidth(image),
  children,
}: Readonly<OcclusionPictureProps>) {
  const [attempt, setAttempt] = useState(0);
  return (
    <div
      className="relative mx-auto select-none"
      style={{ aspectRatio: `${image.width} / ${image.height}`, width }}
    >
      <PictureAttempt
        // A new picture or a retry starts a fresh request.
        key={`${image.src}#${attempt}`}
        src={image.src}
        alt={alt}
        onRetry={() => setAttempt((count) => count + 1)}
      >
        {children}
      </PictureAttempt>
    </div>
  );
}

function screenWidth({ width, height }: ImageOcclusion["image"]): string {
  const natural = Math.max(width, MIN_DISPLAY_WIDTH);
  return `min(100%, ${natural}px, ${(60 * width) / height}svh)`;
}

function PictureAttempt({
  src,
  alt,
  onRetry,
  children,
}: Readonly<{
  src: string;
  alt: string;
  onRetry: () => void;
  children: ReactNode;
}>) {
  const { status, imageProps } = useImageStatus(src);

  if (status === "failed")
    return (
      <ImageLoadError className="h-full min-h-32" onRetry={onRetry}>
        Couldn't load this picture.
      </ImageLoadError>
    );
  return (
    <>
      {/* biome-ignore lint/performance/noImgElement: uploads are already WebP-optimized and sit behind session auth that next/image's optimizer fetch would not carry. */}
      <img
        {...imageProps}
        alt={alt}
        draggable={false}
        className={cn(
          "size-full rounded-md",
          status === "loading" && "opacity-0",
        )}
      />
      {status === "loading" ? (
        <div role="status" className="absolute inset-0">
          <span className="sr-only">Loading picture</span>
          <Skeleton className="size-full rounded-md" />
        </div>
      ) : null}
      {children}
    </>
  );
}

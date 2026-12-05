"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type { EpubReader as EpubReaderType } from "@/components/epubs/epub-reader";

type LazyEpubReaderProps = ComponentProps<typeof EpubReaderType>;

// foliate-js needs browser APIs, so it loads only on EPUB pages.
export const LazyEpubReader = dynamic<LazyEpubReaderProps>(
  () => import("@/components/epubs/epub-reader").then((m) => m.EpubReader),
  { ssr: false },
);

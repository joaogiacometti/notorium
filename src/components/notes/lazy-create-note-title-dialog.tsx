"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type { CreateNoteTitleDialog as CreateNoteTitleDialogType } from "@/components/notes/create-note-title-dialog";

type LazyCreateNoteTitleDialogProps = ComponentProps<
  typeof CreateNoteTitleDialogType
>;

// Note validation loads the editor schema, so the dialog stays out of the
// sidebar's bundle until a note is created.
export const LazyCreateNoteTitleDialog =
  dynamic<LazyCreateNoteTitleDialogProps>(
    () =>
      import("@/components/notes/create-note-title-dialog").then(
        (m) => m.CreateNoteTitleDialog,
      ),
    { ssr: false },
  );

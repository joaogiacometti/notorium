"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { uploadImageFile } from "@/components/shared/tiptap-helpers";
import type { ImageOcclusion } from "@/features/flashcards/image-occlusion";
import { readImageSize } from "@/lib/attachments/image-size";

/**
 * Uploads the picture of an image occlusion card. `onPendingChange` keeps the
 * card from being saved while it runs. Leaving the picture, by closing the
 * dialog or choosing another card type, abandons the upload.
 *
 * @example const { pending, upload } = useOcclusionUpload(setPicture, setPending);
 */
export function useOcclusionUpload(
  onUploaded: (image: ImageOcclusion["image"]) => void,
  onPendingChange: (pending: boolean) => void,
) {
  const [pending, setPending] = useState(false);
  const mounted = useRef(false);
  const reportPending = useEffectEvent(onPendingChange);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!pending) return;
    reportPending(true);
    return () => reportPending(false);
  }, [pending]);

  async function upload(file: File) {
    if (pending) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Choose an image file.");
      return;
    }
    setPending(true);
    try {
      const src = await uploadImageFile(file, "flashcards");
      if (!src || !mounted.current) return;
      const size = await readImageSize(src);
      if (!mounted.current) return;
      if (size) onUploaded({ src, ...size });
      else toast.error("Could not open this picture. Try another one.");
    } finally {
      setPending(false);
    }
  }

  return { pending, upload };
}

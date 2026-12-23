import { common, createLowlight } from "lowlight";
import { MERMAID_LANGUAGE } from "@/lib/editor/code-languages";

export const tiptapLowlight = createLowlight(common);

// Mermaid has no grammar here; without one, auto-detection colors diagram
// source as whatever language it guesses.
tiptapLowlight.registerAlias({ plaintext: [MERMAID_LANGUAGE] });

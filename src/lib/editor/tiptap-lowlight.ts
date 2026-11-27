import { common, createLowlight } from "lowlight";

export const tiptapLowlight = createLowlight(common);

// Mermaid has no grammar here; without one, auto-detection colors diagram
// source as whatever language it guesses.
tiptapLowlight.registerAlias({ plaintext: ["mermaid"] });

import {
  FileUp,
  FolderPlus,
  Ghost,
  Keyboard,
  LaptopMinimal,
  type LucideIcon,
  Moon,
  Sun,
  UserCog,
} from "lucide-react";
import { DOCUMENT_KIND_ICONS } from "@/components/documents/document-kind-icons";
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
import { includesFoldedText } from "@/lib/search/fold";
import type { AppTheme } from "@/lib/theme";

export type SearchCommandGroup = "Create" | "Go to" | "Settings";

/** Dialogs that open straight from a search command. */
export type ContextFreeDialog =
  | "folder"
  | "flashcard"
  | "note"
  | "file"
  | "quiz"
  | "map";

export type SearchCommandAction =
  | { kind: "navigate"; href: string }
  | { kind: "create"; dialog: ContextFreeDialog }
  | { kind: "theme"; theme: AppTheme }
  | { kind: "open-settings" }
  | { kind: "shortcuts-help" };

export interface SearchCommand {
  id: string;
  label: string;
  group: SearchCommandGroup;
  keywords: string[];
  icon: LucideIcon;
  action: SearchCommandAction;
}

export const searchCommands: SearchCommand[] = [
  {
    id: "create-folder",
    label: "Create folder",
    group: "Create",
    keywords: ["new", "add", "create", "folder", "directory", "organize"],
    icon: FolderPlus,
    action: { kind: "create", dialog: "folder" },
  },
  {
    id: "create-flashcard",
    label: "Create flashcard",
    group: "Create",
    keywords: ["new", "add", "create", "flashcard", "card"],
    icon: CONCEPT_ICONS.flashcards,
    action: { kind: "create", dialog: "flashcard" },
  },
  {
    id: "create-note",
    label: "Create note",
    group: "Create",
    keywords: ["new", "add", "create", "note", "document"],
    icon: DOCUMENT_KIND_ICONS.note,
    action: { kind: "create", dialog: "note" },
  },
  {
    id: "add-file",
    label: "Add file",
    group: "Create",
    keywords: [
      "new",
      "add",
      "create",
      "upload",
      "file",
      "pdf",
      "epub",
      "ebook",
      "book",
      "document",
    ],
    icon: FileUp,
    action: { kind: "create", dialog: "file" },
  },
  {
    id: "create-quiz",
    label: "Create quiz",
    group: "Create",
    keywords: [
      "new",
      "add",
      "create",
      "generate",
      "quiz",
      "test",
      "exam",
      "practice",
      "questions",
      "document",
    ],
    icon: DOCUMENT_KIND_ICONS.quiz,
    action: { kind: "create", dialog: "quiz" },
  },
  {
    id: "create-concept-map",
    label: "Create concept map",
    group: "Create",
    keywords: [
      "new",
      "add",
      "create",
      "concept",
      "mind map",
      "diagram",
      "graph",
      "connect",
      "document",
    ],
    icon: DOCUMENT_KIND_ICONS.map,
    action: { kind: "create", dialog: "map" },
  },
  {
    id: "goto-flashcards",
    label: "Go to Flashcards",
    group: "Go to",
    keywords: ["flashcards", "review", "cards", "folders"],
    icon: CONCEPT_ICONS.flashcards,
    action: { kind: "navigate", href: "/flashcards" },
  },
  {
    id: "open-settings",
    label: "Open settings",
    group: "Settings",
    keywords: ["account", "settings", "profile", "preferences"],
    icon: UserCog,
    action: { kind: "open-settings" },
  },
  {
    id: "theme-light",
    label: "Theme: Light",
    group: "Settings",
    keywords: ["theme", "appearance", "light", "bright"],
    icon: Sun,
    action: { kind: "theme", theme: "light" },
  },
  {
    id: "theme-dark",
    label: "Theme: Dark",
    group: "Settings",
    keywords: ["theme", "appearance", "dark", "night"],
    icon: Moon,
    action: { kind: "theme", theme: "dark" },
  },
  {
    id: "theme-halloween",
    label: "Theme: Halloween",
    group: "Settings",
    keywords: ["theme", "appearance", "halloween", "spooky", "pumpkin", "dark"],
    icon: Ghost,
    action: { kind: "theme", theme: "halloween" },
  },
  {
    id: "theme-system",
    label: "Theme: System",
    group: "Settings",
    keywords: ["theme", "appearance", "system", "auto"],
    icon: LaptopMinimal,
    action: { kind: "theme", theme: "system" },
  },
  {
    id: "shortcuts-help",
    label: "Show keyboard shortcuts",
    group: "Settings",
    keywords: ["keyboard", "shortcuts", "help", "keys"],
    icon: Keyboard,
    action: { kind: "shortcuts-help" },
  },
];

/** Group order for rendering commands in the search dialog. */
export const searchCommandGroupOrder: SearchCommandGroup[] = [
  "Create",
  "Go to",
  "Settings",
];

/**
 * Commands whose label or keywords contain `query`, ignoring case and accents.
 * A blank query returns every command.
 *
 * @example
 * filterSearchCommands("THEME").map((command) => command.id); // theme commands
 */
export function filterSearchCommands(query: string): SearchCommand[] {
  const trimmed = query.trim();
  if (trimmed.length === 0) {
    return searchCommands;
  }
  return searchCommands.filter((command) =>
    [command.label, ...command.keywords].some((text) =>
      includesFoldedText(text, trimmed),
    ),
  );
}

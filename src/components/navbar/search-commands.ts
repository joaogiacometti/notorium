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
import { sidebarSections } from "@/components/navbar/sidebar-sections";
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
import { foldSearchText } from "@/lib/search/fold";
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
  /** Words besides the label that find the command. */
  keywords: string[];
  icon: LucideIcon;
  action: SearchCommandAction;
}

const goToCommands = sidebarSections.map(
  (section): SearchCommand => ({
    id: `goto-${section.label.toLowerCase()}`,
    label: `Go to ${section.label}`,
    group: "Go to",
    keywords: section.keywords,
    icon: section.icon,
    action: { kind: "navigate", href: section.href },
  }),
);

/** Every command, in the order search lists them and their groups. */
export const searchCommands: SearchCommand[] = [
  ...goToCommands,
  {
    id: "create-folder",
    label: "Create folder",
    group: "Create",
    keywords: ["new", "add", "directory", "organize"],
    icon: FolderPlus,
    action: { kind: "create", dialog: "folder" },
  },
  {
    id: "create-flashcard",
    label: "Create flashcard",
    group: "Create",
    keywords: ["new", "add", "card"],
    icon: CONCEPT_ICONS.flashcards,
    action: { kind: "create", dialog: "flashcard" },
  },
  {
    id: "create-note",
    label: "Create note",
    group: "Create",
    keywords: ["new", "add", "document"],
    icon: DOCUMENT_KIND_ICONS.note,
    action: { kind: "create", dialog: "note" },
  },
  {
    id: "add-file",
    label: "Add file",
    group: "Create",
    keywords: [
      "new",
      "create",
      "upload",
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
      "generate",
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
    id: "open-settings",
    label: "Open settings",
    group: "Settings",
    keywords: ["account", "profile", "preferences"],
    icon: UserCog,
    action: { kind: "open-settings" },
  },
  {
    id: "theme-light",
    label: "Theme: Light",
    group: "Settings",
    keywords: ["appearance", "bright"],
    icon: Sun,
    action: { kind: "theme", theme: "light" },
  },
  {
    id: "theme-dark",
    label: "Theme: Dark",
    group: "Settings",
    keywords: ["appearance", "night"],
    icon: Moon,
    action: { kind: "theme", theme: "dark" },
  },
  {
    id: "theme-halloween",
    label: "Theme: Halloween",
    group: "Settings",
    keywords: ["appearance", "spooky", "pumpkin", "dark"],
    icon: Ghost,
    action: { kind: "theme", theme: "halloween" },
  },
  {
    id: "theme-system",
    label: "Theme: System",
    group: "Settings",
    keywords: ["appearance", "auto"],
    icon: LaptopMinimal,
    action: { kind: "theme", theme: "system" },
  },
  {
    id: "shortcuts-help",
    label: "Show keyboard shortcuts",
    group: "Settings",
    keywords: ["help", "keys"],
    icon: Keyboard,
    action: { kind: "shortcuts-help" },
  },
];

/**
 * Commands where every word of `query` starts a word of the label or keywords,
 * in any order, ignoring case and accents. Matching inside words would put
 * commands above the library results by accident ("art" in "start"). A blank
 * query returns every command.
 *
 * @example
 * filterSearchCommands("new note").map((command) => command.label); // ["Create note"]
 */
export function filterSearchCommands(query: string): SearchCommand[] {
  const queryWords = foldedWords(query);
  return searchCommands.filter((command) => {
    const commandWords = foldedWords(
      [command.label, ...command.keywords].join(" "),
    );
    return queryWords.every((queryWord) =>
      commandWords.some((word) => word.startsWith(queryWord)),
    );
  });
}

// Punctuation stays, so "c++" is not the "c" that starts "cards".
function foldedWords(text: string): string[] {
  return foldSearchText(text).split(/\s+/).filter(Boolean);
}

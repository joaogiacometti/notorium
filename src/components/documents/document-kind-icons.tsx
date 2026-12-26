import {
  BookOpenIcon,
  FileIcon,
  FilePdfIcon,
  NoteIcon,
  SealQuestionIcon,
  TreeStructureIcon,
} from "@phosphor-icons/react/ssr";
import type { IconComponent } from "@/components/shared/icon-component";
import type { DocumentKind } from "@/features/documents/types";
import type { FileType } from "@/features/files/types";

/** One icon per document kind, for places that name a kind but not a file
 * format (create menus, counts). Outlined; an actual document is a solid
 * {@link DocumentIcon}.
 * @example const Icon = DOCUMENT_KIND_ICONS.note;
 */
export const DOCUMENT_KIND_ICONS = {
  note: NoteIcon,
  file: FileIcon,
  quiz: SealQuestionIcon,
  map: TreeStructureIcon,
} as const satisfies Record<DocumentKind, IconComponent>;

interface FileTypeDisplay {
  icon: IconComponent;
  label: string;
}

/** One icon and spoken name per file format, so a PDF and an EPUB differ.
 * Typed by `string` so a format this client does not know yet (say,
 * mid-deploy) reads as missing instead of crashing.
 */
const FILE_TYPE_DISPLAY: Record<string, FileTypeDisplay> = {
  pdf: { icon: FilePdfIcon, label: "PDF" },
  epub: { icon: BookOpenIcon, label: "EPUB" },
} satisfies Record<FileType, FileTypeDisplay>;

/** Just enough of a document to pick its icon and format label. */
export type DocumentIconTarget =
  | { kind: "note" }
  | { kind: "quiz" }
  | { kind: "map" }
  | { kind: "file"; type?: FileType };

interface DocumentDisplayProps {
  document: DocumentIconTarget;
}

function getFileTypeDisplay(
  document: DocumentIconTarget,
): FileTypeDisplay | undefined {
  return document.kind === "file" && document.type
    ? FILE_TYPE_DISPLAY[document.type]
    : undefined;
}

/** A document's decorative icon, solid: files by format, the rest by kind, and
 * the generic file icon for a format this client does not know.
 * @example <DocumentIcon document={document} className="size-4.5 shrink-0" />
 */
export function DocumentIcon({
  document,
  className,
}: Readonly<DocumentDisplayProps & { className?: string }>) {
  const Icon =
    document.kind === "file"
      ? (getFileTypeDisplay(document)?.icon ?? DOCUMENT_KIND_ICONS.file)
      : DOCUMENT_KIND_ICONS[document.kind];
  return <Icon weight="fill" className={className} aria-hidden />;
}

const KIND_FORMAT_LABELS = { quiz: "quiz", map: "concept map" };

/** Screen-reader ", PDF" or ", quiz" after a title, since its icon is
 * decorative. Renders nothing for notes and unknown formats.
 * @example <span>{document.title}</span><DocumentFormatLabel document={document} />
 */
export function DocumentFormatLabel({
  document,
}: Readonly<DocumentDisplayProps>) {
  const label =
    document.kind === "quiz" || document.kind === "map"
      ? KIND_FORMAT_LABELS[document.kind]
      : getFileTypeDisplay(document)?.label;
  return label ? <span className="sr-only">, {label}</span> : null;
}

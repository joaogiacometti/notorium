import type { FileType } from "@/features/files/types";
import { LIMITS } from "@/lib/config/limits";
import { validationMessage } from "@/lib/validations/validation-messages";

interface FileFormat {
  type: FileType;
  contentType: string;
  extension: string;
}

/** How each file type is recognized on upload. Supporting a new type starts
 * here; its icon and screen-reader label live in
 * `components/documents/document-kind-icons.tsx`. */
const FORMAT_BY_TYPE = {
  pdf: { contentType: "application/pdf", extension: ".pdf" },
  epub: { contentType: "application/epub+zip", extension: ".epub" },
} as const satisfies Record<FileType, Omit<FileFormat, "type">>;

const FILE_FORMATS: readonly FileFormat[] = Object.entries(FORMAT_BY_TYPE).map(
  ([type, format]) => ({ type: type as FileType, ...format }),
);

/** Content types media storage accepts for direct file uploads. */
export const SUPPORTED_FILE_CONTENT_TYPES = FILE_FORMATS.map(
  (format) => format.contentType,
);

/** `accept` value for file pickers: every supported content type and extension. */
export const SUPPORTED_FILE_ACCEPT = FILE_FORMATS.flatMap((format) => [
  format.contentType,
  format.extension,
]).join(",");

function formatFromContentType(contentType: string): FileFormat | null {
  return (
    FILE_FORMATS.find((format) => format.contentType === contentType) ?? null
  );
}

function formatFromName(fileName: string): FileFormat | null {
  const name = fileName.toLowerCase();
  return FILE_FORMATS.find((format) => name.endsWith(format.extension)) ?? null;
}

/** @example fileTypeFromContentType("application/pdf"); // "pdf" */
export function fileTypeFromContentType(contentType: string): FileType | null {
  return formatFromContentType(contentType)?.type ?? null;
}

/**
 * The format of a picked file. Browsers often leave `type` empty or generic
 * for e-books (no registered type on the system), so the extension decides
 * when the type names no supported format.
 *
 * @example detectFileFormat({ name: "book.epub", type: "" })?.contentType; // "application/epub+zip"
 */
export function detectFileFormat(file: {
  name: string;
  type: string;
}): FileFormat | null {
  return formatFromContentType(file.type) ?? formatFromName(file.name);
}

/**
 * A default document title from an uploaded file name: a supported extension
 * is dropped and the result is clipped to the title limit.
 *
 * @example fileTitleFromFileName("Linear_Algebra.pdf"); // "Linear_Algebra"
 */
export function fileTitleFromFileName(fileName: string): string {
  const format = formatFromName(fileName);
  const name = format ? fileName.slice(0, -format.extension.length) : fileName;
  return name.trim().slice(0, LIMITS.fileTitleMax);
}

/**
 * Checks a picked file before any upload starts. Returns a validation message
 * key (resolved by `FieldError`), or null when the file is a supported type
 * within the size limit.
 *
 * @example getFileProblem(file); // null | "Validation.files.fileEmpty"
 */
export function getFileProblem(file: {
  name: string;
  type: string;
  size: number;
}): string | null {
  if (!detectFileFormat(file)) {
    return validationMessage("Validation.files.fileRequired");
  }
  if (file.size === 0) {
    return validationMessage("Validation.files.fileEmpty");
  }
  if (file.size > LIMITS.fileMaxBytes) {
    return validationMessage("Validation.files.fileMaxSize", {
      maxMb: LIMITS.fileMaxMegabytes,
    });
  }
  return null;
}

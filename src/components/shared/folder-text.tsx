import { cn } from "@/lib/utils";

interface FolderTextProps {
  value: string;
  className?: string;
}

const LONG_TOKEN_CHUNK_SIZE = 12;
const SOFT_HYPHEN = "\u00ad";
const LONG_TOKEN_PATTERN = /\S{13,}/g;
const LONG_TOKEN_CHUNK_PATTERN = new RegExp(
  `.{1,${LONG_TOKEN_CHUNK_SIZE}}`,
  "g",
);

export function FolderText({ value, className }: Readonly<FolderTextProps>) {
  return (
    <span
      className={cn(
        "min-w-0 max-w-full whitespace-normal wrap-break-word hyphens-manual",
        className,
      )}
    >
      {addSoftHyphensToLongTokens(value)}
    </span>
  );
}

function addSoftHyphensToLongTokens(value: string): string {
  return value.replaceAll(LONG_TOKEN_PATTERN, (token) =>
    (token.match(LONG_TOKEN_CHUNK_PATTERN) ?? [token]).join(SOFT_HYPHEN),
  );
}

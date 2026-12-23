interface CodeLanguage {
  /** The one name saved in documents and written in Markdown fences. */
  id: string;
  label: string;
  /** Other names people type or paste, matched on input and in search. */
  aliases: readonly string[];
}

export const PLAIN_TEXT_LANGUAGE = "plaintext";
export const MERMAID_LANGUAGE = "mermaid";

/**
 * Languages a code block can be set to, in display order: plain text, then
 * alphabetical. Ids are highlight.js names, except where it files two
 * languages under one name (HTML with XML, TOML with INI).
 */
export const CODE_LANGUAGES: readonly CodeLanguage[] = [
  {
    id: PLAIN_TEXT_LANGUAGE,
    label: "Plain text",
    aliases: ["text", "txt", "plain"],
  },
  { id: "arduino", label: "Arduino", aliases: ["ino"] },
  { id: "bash", label: "Bash", aliases: ["sh", "zsh", "shellscript"] },
  { id: "c", label: "C", aliases: ["h"] },
  { id: "csharp", label: "C#", aliases: ["cs", "c#"] },
  {
    id: "cpp",
    label: "C++",
    aliases: ["c++", "cc", "cxx", "hpp", "hh", "hxx", "h++"],
  },
  { id: "css", label: "CSS", aliases: [] },
  { id: "diff", label: "Diff", aliases: ["patch"] },
  { id: "go", label: "Go", aliases: ["golang"] },
  { id: "graphql", label: "GraphQL", aliases: ["gql"] },
  { id: "html", label: "HTML", aliases: ["xhtml"] },
  { id: "ini", label: "INI", aliases: [] },
  { id: "java", label: "Java", aliases: ["jsp"] },
  {
    id: "javascript",
    label: "JavaScript",
    aliases: ["js", "jsx", "mjs", "cjs", "javascriptreact"],
  },
  { id: "json", label: "JSON", aliases: ["jsonc", "json5"] },
  { id: "kotlin", label: "Kotlin", aliases: ["kt", "kts"] },
  { id: "less", label: "Less", aliases: [] },
  { id: "lua", label: "Lua", aliases: ["pluto"] },
  { id: "makefile", label: "Makefile", aliases: ["make", "mk", "mak"] },
  { id: "markdown", label: "Markdown", aliases: ["md", "mkdown", "mkd"] },
  { id: MERMAID_LANGUAGE, label: "Mermaid", aliases: [] },
  {
    id: "objectivec",
    label: "Objective-C",
    aliases: [
      "objc",
      "obj-c",
      "objective-c",
      "mm",
      "obj-c++",
      "objective-c++",
      "objective-cpp",
    ],
  },
  { id: "perl", label: "Perl", aliases: ["pl", "pm"] },
  { id: "php", label: "PHP", aliases: [] },
  { id: "php-template", label: "PHP template", aliases: [] },
  { id: "python", label: "Python", aliases: ["py", "gyp", "ipython"] },
  { id: "python-repl", label: "Python REPL", aliases: ["pycon"] },
  { id: "r", label: "R", aliases: [] },
  {
    id: "ruby",
    label: "Ruby",
    aliases: ["rb", "gemspec", "podspec", "thor", "irb"],
  },
  { id: "rust", label: "Rust", aliases: ["rs"] },
  { id: "scss", label: "SCSS", aliases: [] },
  {
    id: "shell",
    label: "Shell session",
    aliases: ["console", "shellsession"],
  },
  { id: "sql", label: "SQL", aliases: [] },
  { id: "swift", label: "Swift", aliases: [] },
  { id: "toml", label: "TOML", aliases: [] },
  {
    id: "typescript",
    label: "TypeScript",
    aliases: ["ts", "tsx", "mts", "cts", "typescriptreact"],
  },
  { id: "vbnet", label: "Visual Basic .NET", aliases: ["vb"] },
  { id: "wasm", label: "WebAssembly", aliases: [] },
  {
    id: "xml",
    label: "XML",
    aliases: ["rss", "atom", "xjb", "xsd", "xsl", "plist", "wsf", "svg"],
  },
  { id: "yaml", label: "YAML", aliases: ["yml"] },
];

const idsByName = new Map(
  CODE_LANGUAGES.flatMap(({ id, aliases }) =>
    [id, ...aliases].map((name) => [name, id] as const),
  ),
);
const labelsById = new Map(CODE_LANGUAGES.map(({ id, label }) => [id, label]));

/**
 * The name to save for a language someone typed, pasted, or wrote in a fence.
 * A fence can carry more after the language, which is not part of its name.
 * Unknown languages keep their own name.
 *
 * @example
 * codeLanguageId("JS"); // "javascript"
 * codeLanguageId("haskell"); // "haskell"
 */
export function codeLanguageId(name: string | null | undefined): string {
  const [language = ""] = (name ?? "").trim().toLowerCase().split(/\s/);
  return idsByName.get(language) ?? (language || PLAIN_TEXT_LANGUAGE);
}

/**
 * What a block's saved language reads as; names outside the list show as saved.
 *
 * @example codeLanguageLabel("csharp"); // "C#"
 */
export function codeLanguageLabel(id: string): string {
  return labelsById.get(id) ?? id;
}

/**
 * Languages matching a search by name or alias, best match first.
 *
 * @example searchCodeLanguages("js")[0]?.label; // "JavaScript"
 */
export function searchCodeLanguages(query: string): readonly CodeLanguage[] {
  const search = query.trim().toLowerCase();
  if (!search) return CODE_LANGUAGES;
  return CODE_LANGUAGES.map((language) => ({
    language,
    rank: matchRank(language, search),
  }))
    .filter(({ rank }) => rank < NO_MATCH)
    .sort((a, b) => a.rank - b.rank)
    .map(({ language }) => language);
}

const NO_MATCH = 4;

function matchRank({ id, label, aliases }: CodeLanguage, search: string) {
  const name = label.toLowerCase();
  const names = [name, id, ...aliases];
  if (names.includes(search)) return 0;
  if (name.startsWith(search)) return 1;
  if (names.some((candidate) => candidate.startsWith(search))) return 2;
  if (name.includes(search)) return 3;
  return NO_MATCH;
}

import type { Mermaid } from "mermaid";

/** Why a diagram didn't draw, so the view can say what the user should do. */
export type MermaidFailure = "load" | "math" | "outside-content" | "syntax";

export class MermaidRenderError extends Error {
  constructor(readonly failure: MermaidFailure) {
    super(`Mermaid diagram failed: ${failure}`);
  }
}

// Mermaid draws $$...$$ labels as KaTeX HTML inside foreignObject, which the
// SVG-only sanitizer drops, so those labels would silently come out blank.
const MATH_LABEL = /\$\$[\s\S]*?\$\$/;

// Style statements become CSS that applies while Mermaid draws in the live
// page, so a resource reference there would load before any sanitizing.
// Statements may also follow a `;`, so each runs from its keyword to the line end.
const STYLE_STATEMENT =
  /(?:^|[;\s])(?:style|classDef|linkStyle)\b[^\r\n\u2028\u2029]*/gi;
const CSS_RESOURCE = /url\s*\(|image-set\s*\(|@import/i;
const CSS_ESCAPE = /\\([0-9a-f]{1,6})\s?|\\([\s\S])/gi;

// Diagram source can carry its own config; these keys stay app-controlled so
// a diagram can't restyle the app or re-enable HTML labels the sanitizer drops.
const SECURE_CONFIG_KEYS = [
  "secure",
  "securityLevel",
  "startOnLoad",
  "maxTextSize",
  "maxEdges",
  "suppressErrorRendering",
  "htmlLabels",
  "themeCSS",
  "themeVariables",
  "fontFamily",
  "altFontFamily",
];

const DIAGRAM_FONT_SIZE = 14;

let renderCount = 0;
let queue: Promise<unknown> = Promise.resolve();

function decodeCssEscapes(css: string) {
  return css.replace(CSS_ESCAPE, (_, hex: string | undefined, char: string) => {
    if (!hex) return char;
    const code = Number.parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "�";
  });
}

function stylesLoadResources(source: string) {
  return (source.match(STYLE_STATEMENT) ?? []).some((statement) =>
    CSS_RESOURCE.test(decodeCssEscapes(statement)),
  );
}

/**
 * Image shapes are fetched while Mermaid measures them, so they are found in
 * the parsed diagram (whatever YAML spelling the source used) before drawing.
 * getDiagramFromText is Mermaid's internal parse; parse() exposes no nodes.
 */
async function hasImageShapes(mermaid: Mermaid, source: string) {
  const diagram = await mermaid.mermaidAPI.getDiagramFromText(source);
  const db = diagram.db as {
    getData?: () => { nodes?: { img?: unknown }[] };
  };
  return db.getData?.().nodes?.some((node) => Boolean(node.img)) ?? false;
}

/**
 * Mermaid needs concrete colors, while app tokens are oklch and may be
 * translucent, so each token is painted over the surface and read back.
 */
function readThemeVariables(surface: string) {
  const root = getComputedStyle(document.documentElement);
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const background = root.getPropertyValue("--background").trim();
  const paint = (color: string) => {
    if (!context) return color;
    for (const layer of [background, surface, color]) {
      context.fillStyle = layer;
      context.fillRect(0, 0, 1, 1);
    }
    const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
    return `rgb(${red}, ${green}, ${blue})`;
  };
  const token = (name: string) => paint(root.getPropertyValue(name).trim());
  const page = paint(surface);
  const node = token("--muted");
  const text = token("--foreground");
  const line = token("--muted-foreground");
  return {
    darkMode: root.colorScheme.includes("dark"),
    fontSize: `${DIAGRAM_FONT_SIZE}px`,
    background: page,
    primaryColor: node,
    primaryTextColor: text,
    primaryBorderColor: line,
    secondaryColor: node,
    tertiaryColor: page,
    lineColor: line,
    edgeLabelBackground: page,
    clusterBorder: line,
    noteBkgColor: node,
    noteTextColor: text,
    noteBorderColor: line,
  };
}

async function loadRenderer() {
  try {
    const [{ default: mermaid }, { default: DOMPurify }] = await Promise.all([
      import("mermaid"),
      import("dompurify"),
    ]);
    return { mermaid, DOMPurify };
  } catch {
    throw new MermaidRenderError("load");
  }
}

/**
 * Draws Mermaid source as SVG markup. Mermaid and the sanitizer load on first
 * use so documents without diagrams never download them, and renders run one
 * at a time because Mermaid keeps its configuration and scratch DOM in global
 * state. Colors follow the app theme over `surface`, the CSS color the
 * diagram sits on. Rejects with a {@link MermaidRenderError}.
 *
 * @example
 * const svg = await renderMermaidDiagram("classDiagram\n  A <|-- B", "white");
 */
export async function renderMermaidDiagram(
  source: string,
  surface: string,
): Promise<string> {
  if (MATH_LABEL.test(source)) throw new MermaidRenderError("math");
  if (stylesLoadResources(source))
    throw new MermaidRenderError("outside-content");
  const result = queue.then(async () => {
    const { mermaid, DOMPurify } = await loadRenderer();
    mermaid.initialize({
      startOnLoad: false,
      // Strict escapes labels and disables click handlers; SVG labels avoid
      // foreignObject HTML, so the SVG-only sanitizer below keeps every label.
      securityLevel: "strict",
      htmlLabels: false,
      suppressErrorRendering: true,
      secure: SECURE_CONFIG_KEYS,
      // Flat shapes in app colors, matching the rest of the UI.
      look: "classic",
      theme: "base",
      // Top-level font settings also drive text measuring and copy into the theme.
      fontFamily: getComputedStyle(document.body).fontFamily,
      fontSize: DIAGRAM_FONT_SIZE,
      themeVariables: readThemeVariables(surface),
    });
    let svg: string;
    try {
      if (await hasImageShapes(mermaid, source))
        throw new MermaidRenderError("outside-content");
      renderCount += 1;
      ({ svg } = await mermaid.render(
        `mermaid-diagram-${renderCount}`,
        source,
      ));
    } catch (error) {
      throw error instanceof MermaidRenderError
        ? error
        : new MermaidRenderError("syntax");
    }
    return DOMPurify.sanitize(svg, {
      USE_PROFILES: { svg: true, svgFilters: true },
      FORBID_TAGS: ["image"],
    });
  });
  queue = result.catch(() => undefined);
  return result;
}

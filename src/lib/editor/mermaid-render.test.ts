// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Real Mermaid needs browser layout APIs jsdom lacks. This named fake parses
// "@{ img" as an image node and "invalid" as a syntax error.
function fakeMermaid() {
  const parse = async (source: string) => {
    if (source.includes("invalid")) throw new Error("Parse error");
    return source.includes("@{ img")
      ? [{ img: "https://example.com/a.png" }]
      : [{}];
  };
  return {
    default: {
      initialize: () => undefined,
      mermaidAPI: {
        getDiagramFromText: async (source: string) => {
          const nodes = await parse(source);
          return { db: { getData: () => ({ nodes }) } };
        },
      },
      render: async (id: string, source: string) => {
        await parse(source);
        return { svg: `<svg id="${id}"><text>${source}</text></svg>` };
      },
    },
  };
}

async function draw(source: string) {
  const { renderMermaidDiagram } = await import("@/lib/editor/mermaid-render");
  return renderMermaidDiagram(source, "white");
}

async function failureOf(source: string) {
  const { MermaidRenderError } = await import("@/lib/editor/mermaid-render");
  const error = await draw(source).catch((e) => e);
  expect(error).toBeInstanceOf(MermaidRenderError);
  return error.failure;
}

describe("renderMermaidDiagram", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.doMock("mermaid", fakeMermaid);
    // jsdom has no canvas; theme colors then pass through unconverted.
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });

  afterEach(() => {
    vi.doUnmock("mermaid");
    vi.restoreAllMocks();
  });

  it.each([
    'flowchart TD\n  A@{ img: "https://example.com/a.png" }',
    "classDiagram\n  class A\n  style A fill:URL (//example.com/x)",
    "classDiagram\n  class A\n  style A fill:u\\72l(//example.com/x)",
    'flowchart TD\n  A\n  classDef c mask:image-set("//example.com/x" 1x)',
    "stateDiagram-v2\n  A --> B; style A mask-image:url(//example.com/x)",
  ])("refuses diagrams that load outside resources: %s", async (source) => {
    expect(await failureOf(source)).toBe("outside-content");
  });

  it("draws labels that only mention urls or images", async () => {
    const svg = await draw(
      'flowchart LR\n  A["background: url(bg.png)"] --> B\n  C["img: photo"]',
    );

    expect(svg).toContain("background: url(bg.png)");
  });

  it("refuses math labels, which would draw blank", async () => {
    expect(await failureOf("sequenceDiagram\n  A->>B: $$x^2$$")).toBe("math");
  });

  it("reports syntax errors", async () => {
    expect(await failureOf("invalid diagram")).toBe("syntax");
  });

  it("reports a renderer that can't load apart from syntax errors", async () => {
    // An offline client, or a chunk removed by a newer deploy.
    vi.doMock("mermaid", () => {
      throw new Error("Failed to fetch dynamically imported module");
    });

    expect(await failureOf("classDiagram\n  Animal <|-- Dog")).toBe("load");
  });
});

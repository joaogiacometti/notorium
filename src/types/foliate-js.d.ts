// The parts of foliate-js (plain JavaScript, no types) the EPUB reader uses.
// See https://github.com/johnfactotum/foliate-js; keep this to what is called.

declare module "foliate-js/vendor/zip.js" {
  export function configure(options: { useWebWorkers: boolean }): void;
  export class BlobReader {
    constructor(blob: Blob);
  }
  // Type-only marker for what a writer produces; zip.js has no such field.
  interface Writer<Output> {
    readonly output?: Output;
  }
  export class TextWriter implements Writer<string> {
    readonly output?: string;
  }
  export class BlobWriter implements Writer<Blob> {
    constructor(type?: string);
    readonly output?: Blob;
  }
  export interface ZipEntry {
    filename: string;
    directory: boolean;
    uncompressedSize: number;
    getData<Output>(writer: Writer<Output>): Promise<Output>;
  }
  export class ZipReader {
    constructor(reader: BlobReader);
    getEntries(): Promise<ZipEntry[]>;
    close(): Promise<void>;
  }
}

declare module "foliate-js/epub.js" {
  export interface EpubLoader {
    loadText(name: string): Promise<string | null> | null;
    loadBlob(name: string, type?: string): Promise<Blob | null> | null;
    getSize(name: string): number;
  }
  export class EPUB {
    constructor(loader: EpubLoader);
    init(): Promise<FoliateBook>;
  }
}

declare module "foliate-js/view.js" {
  export class View extends HTMLElement {}
}

/** A book as foliate-js opened it. */
interface FoliateBook {
  metadata?: { title?: string | Record<string, string>; language?: string };
  rendition?: { layout?: string };
  dir?: string;
  toc?: FoliateTocItem[];
  pageList?: FoliateTocItem[];
  sections: { linear?: string; size: number }[];
  /** Fires `load` (may veto a resource) and `data` (may rewrite one). */
  transformTarget?: EventTarget;
}

interface FoliateTocItem {
  label: string;
  href: string;
  subitems?: FoliateTocItem[] | null;
}

/** `relocate` event detail: where the reader is now. */
interface FoliateLocation {
  cfi: string;
  /** Through the whole book, 0..1. */
  fraction: number;
  location?: { current: number; next: number; total: number };
  section?: { current: number; total: number };
  tocItem?: { label: string; href: string } | null;
  pageItem?: { label: string } | null;
  range?: Range;
}

interface FoliateRenderer extends HTMLElement {
  setStyles(styles: string | [string, string]): void;
  getContents(): { doc: Document; index: number }[];
  /** Shows a section without recording it in the view's history. */
  goTo(target: { index: number }): Promise<void>;
  next(): Promise<void>;
  prev(): Promise<void>;
  /** The scrolling axis ("height" unless the text is vertical) and its length. */
  readonly sideProp?: "width" | "height";
  readonly size?: number;
  /** Whether no page comes before or after; fixed-layout renderers lack them. */
  readonly atStart?: boolean;
  readonly atEnd?: boolean;
  /** Lays reflowable text out again; fixed-layout renderers lack it. */
  render?(): void;
}

interface FoliateView extends HTMLElement {
  book: FoliateBook;
  renderer: FoliateRenderer;
  isFixedLayout: boolean;
  lastLocation: FoliateLocation | null;
  history: EventTarget & { canGoBack: boolean; back(): void };
  open(book: FoliateBook): Promise<void>;
  init(options: {
    lastLocation?: string | { fraction: number } | null;
    showTextStart?: boolean;
  }): Promise<void>;
  close(): void;
  goTo(target: string | number | { fraction: number }): Promise<unknown>;
  goToFraction(fraction: number): Promise<void>;
  /** Scrolled text moves `distance` pixels, or a screenful; paged text a page. */
  next(distance?: number): Promise<void>;
  prev(distance?: number): Promise<void>;
  resolveNavigation(target: string | { fraction: number }): unknown;
}

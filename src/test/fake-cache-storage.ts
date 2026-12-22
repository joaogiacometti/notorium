/** The browser's Cache Storage, in memory; it keeps only bodies that arrive whole. */
export class FakeCacheStorage {
  /** Set when the browser can no longer read what it kept. */
  damaged = false;
  private readonly caches = new Map<string, Map<string, Response>>();

  open = async (name: string) => {
    const kept = this.caches.get(name) ?? new Map<string, Response>();
    this.caches.set(name, kept);
    return {
      match: async (url: string) => {
        if (this.damaged) throw new Error("Unexpected internal error");
        return kept.get(url)?.clone();
      },
      put: async (url: string, response: Response) => {
        const { status, headers } = response;
        const body = await response.arrayBuffer();
        kept.set(url, new Response(body, { status, headers }));
      },
      delete: async (url: string) => kept.delete(url),
    };
  };

  delete = async (name: string) => this.caches.delete(name);

  get fileCount(): number {
    return Array.from(this.caches.values()).reduce(
      (count, kept) => count + kept.size,
      0,
    );
  }
}

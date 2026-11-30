import type { SearchData } from "@/features/search/types";
import { fetchReadApi } from "@/lib/read-api/read-api-client";

/**
 * Run a global search; the server returns empty groups for short queries.
 *
 * @example
 * const results = await fetchSearchData("mitosis");
 */
export function fetchSearchData(query: string): Promise<SearchData> {
  return fetchReadApi<SearchData>("/api/search", { q: query });
}

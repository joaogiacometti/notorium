/** Next pages receive arrays for repeated keys. Match URLSearchParams.get
 * on the client and in read routes, retaining getAll for multi-value fields. */
export type PageParams = Record<string, string | string[] | undefined>;

export function pageSearchParams(input: PageParams) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value]) {
      params.append(key, item);
    }
  }
  return params;
}

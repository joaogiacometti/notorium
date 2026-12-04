/**
 * One-off move of stored PDFs from `notorium/pdfs/` to `notorium/files/`,
 * run once against production after the `file` table migration deploys.
 * Delete this script once it has run.
 *
 * Each blob is copied, its `file.blob_pathname` row is updated, then the
 * original is deleted, so a rerun after any failure picks up where it stopped.
 * Blobs left under `notorium/pdfs/` with no row are deleted at the end: the
 * orphan sweep no longer scans that prefix.
 *
 * Dry run (default), then apply:
 *   DATABASE_URL=… BLOB_READ_WRITE_TOKEN=… node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/move-pdf-blobs-to-files.ts
 *   … scripts/move-pdf-blobs-to-files.ts --apply
 */
import { copy, del, list } from "@vercel/blob";
import pg from "pg";

const OLD_PREFIX = "notorium/pdfs/";
const NEW_PREFIX = "notorium/files/";
const PDF_CONTENT_TYPE = "application/pdf";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
}

async function listOldBlobPathnames(token: string): Promise<string[]> {
  const pathnames: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: OLD_PREFIX, cursor, token });
    pathnames.push(...page.blobs.map((blob) => blob.pathname));
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return pathnames;
}

async function main(): Promise<void> {
  const apply = process.argv.includes("--apply");
  const token = requireEnv("BLOB_READ_WRITE_TOKEN");
  const db = new pg.Client({ connectionString: requireEnv("DATABASE_URL") });
  await db.connect();

  try {
    const { rows } = await db.query<{ id: string; blob_pathname: string }>(
      "select id, blob_pathname from file where blob_pathname like $1",
      [`${OLD_PREFIX}%`],
    );
    console.log(`${rows.length} file rows point under ${OLD_PREFIX}`);

    for (const row of rows) {
      const from = row.blob_pathname;
      const to = `${NEW_PREFIX}${from.slice(OLD_PREFIX.length)}`;
      console.log(`${apply ? "move" : "would move"} ${from} -> ${to}`);
      if (!apply) continue;

      await copy(from, to, {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: PDF_CONTENT_TYPE,
        token,
      });
      await db.query(
        "update file set blob_pathname = $1 where id = $2 and blob_pathname = $3",
        [to, row.id, from],
      );
      await del(from, { token });
    }

    // Applied moves leave no row under the old prefix; a dry run keeps them all.
    const stillReferenced = new Set(
      apply ? [] : rows.map((row) => row.blob_pathname),
    );
    const orphans = (await listOldBlobPathnames(token)).filter(
      (pathname) => !stillReferenced.has(pathname),
    );
    console.log(
      `${orphans.length} unreferenced blobs under ${OLD_PREFIX} ${apply ? "deleted" : "would be deleted"}`,
    );
    if (apply && orphans.length > 0) {
      await del(orphans, { token });
    }
  } finally {
    await db.end();
  }
}

await main();

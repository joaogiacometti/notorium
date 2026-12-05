// @vitest-environment jsdom

import { describe, expect, it } from "vitest";
import {
  assertNoDrm,
  EpubDrmError,
  encryptsContent,
  openEpubArchive,
  readEpubTitle,
  readPackageTitle,
} from "@/components/epubs/epub-archive";
import { buildEpubFixture } from "@/test/epub-fixture";

const CHAPTERS = [{ title: "One", paragraphs: ["Call me Ishmael."] }];

function asBlob(bytes: Uint8Array): Blob {
  return new Blob([bytes.slice().buffer], { type: "application/epub+zip" });
}

describe("readEpubTitle", () => {
  it("reads the title the book declares", async () => {
    const file = asBlob(
      buildEpubFixture({
        title: "On the Origin of Species",
        chapters: CHAPTERS,
      }),
    );

    await expect(readEpubTitle(file)).resolves.toBe("On the Origin of Species");
  });

  it("returns null for a file that is not an EPUB", async () => {
    await expect(readEpubTitle(new Blob(["not a zip"]))).resolves.toBeNull();
  });
});

describe("readPackageTitle", () => {
  it("prefers the title refined as the main title", () => {
    const opf = `<package xmlns="http://www.idpf.org/2007/opf"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title id="s">A Series</dc:title><dc:title id="t">  The   Book </dc:title><meta refines="#t" property="title-type">main</meta></metadata></package>`;

    expect(readPackageTitle(opf)).toBe("The Book");
  });

  it("returns null when the book has no title", () => {
    expect(
      readPackageTitle('<package xmlns="http://www.idpf.org/2007/opf"/>'),
    ).toBeNull();
  });
});

describe("DRM detection", () => {
  it("rejects a book whose chapters are encrypted", async () => {
    const archive = await openEpubArchive(
      asBlob(buildEpubFixture({ chapters: CHAPTERS, drm: true })),
    );

    await expect(assertNoDrm(archive)).rejects.toBeInstanceOf(EpubDrmError);
  });

  it("opens a book without encryption", async () => {
    const archive = await openEpubArchive(
      asBlob(buildEpubFixture({ chapters: CHAPTERS })),
    );

    await expect(assertNoDrm(archive)).resolves.toBeUndefined();
  });

  it("allows obfuscated fonts, which the standard permits", () => {
    expect(
      encryptsContent(
        '<encryption xmlns:enc="http://www.w3.org/2001/04/xmlenc#"><enc:EncryptedData><enc:EncryptionMethod Algorithm="http://www.idpf.org/2008/embedding"/></enc:EncryptedData></encryption>',
      ),
    ).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import {
  buildContentSecurityPolicy,
  createCspNonce,
} from "@/lib/server/content-security-policy";

function directives(policy: string): Map<string, string[]> {
  return new Map(
    policy.split("; ").map((directive) => {
      const [name, ...sources] = directive.split(" ");
      return [name, sources];
    }),
  );
}

describe("buildContentSecurityPolicy", () => {
  it("runs only scripts carrying the nonce or loaded by them", () => {
    const scripts = directives(
      buildContentSecurityPolicy({ nonce: "abc", development: false }),
    ).get("script-src");

    expect(scripts).toContain("'nonce-abc'");
    expect(scripts).toContain("'strict-dynamic'");
    expect(scripts).not.toContain("'unsafe-inline'");
    expect(scripts).not.toContain("'unsafe-eval'");
    expect(scripts).not.toContain("blob:");
  });

  it("allows eval only in development", () => {
    const scripts = directives(
      buildContentSecurityPolicy({ nonce: "abc", development: true }),
    ).get("script-src");

    expect(scripts).toContain("'unsafe-eval'");
  });

  it("lets book frames load from blob URLs and keeps the app out of frames", () => {
    const policy = directives(
      buildContentSecurityPolicy({ nonce: "abc", development: false }),
    );

    expect(policy.get("frame-src")).toContain("blob:");
    expect(policy.get("frame-ancestors")).toEqual(["'none'"]);
    expect(policy.get("object-src")).toEqual(["'none'"]);
  });
});

describe("createCspNonce", () => {
  it("differs on every call", () => {
    expect(createCspNonce()).not.toBe(createCspNonce());
  });
});

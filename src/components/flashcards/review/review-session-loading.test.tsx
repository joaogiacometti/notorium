import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ReviewSessionLoading } from "@/components/flashcards/review/review-session-loading";

describe("ReviewSessionLoading", () => {
  it("renders the session frame without sidebar or page chrome", () => {
    const markup = renderToStaticMarkup(<ReviewSessionLoading />);

    expect(markup).toContain('data-testid="review-session-loading"');
    expect(markup).toContain("h-svh");
    expect(markup).not.toContain("<nav");
  });
});

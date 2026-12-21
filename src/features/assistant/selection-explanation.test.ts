import { describe, expect, it, vi } from "vitest";
import {
  createFakeStreamingModel,
  readStreamedText,
} from "@/test/fake-streaming-model";

const getAiModelMock = vi.fn();
vi.mock("@/lib/ai/provider", () => ({ getAiModel: getAiModelMock }));
vi.mock("@/lib/ai/config", () => ({
  resolveAiSettings: () => ({
    model: "test/model",
    apiKey: "test-key",
    reasoningEffort: "none",
  }),
}));

describe("selection explanations", () => {
  it("explains a term with no tools, sending context only as user material", async () => {
    const model = createFakeStreamingModel("Average revenue per user.");
    getAiModelMock.mockReturnValue(model);
    const { streamSelectionExplanation } = await import(
      "@/features/assistant/selection-explanation"
    );
    const selection = { text: "ARPU", context: "ARPU grew last quarter." };
    const result = await streamSelectionExplanation({
      selection,
    });
    expect(readStreamedText(await result.response.text())).toBe(
      "Average revenue per user.",
    );
    const call = model.doStreamCalls[0];
    expect(call.prompt).toHaveLength(2);
    expect(JSON.stringify(call.prompt[0])).not.toContain(selection.context);
    expect(call.prompt[1]).toMatchObject({
      role: "user",
      content: [
        {
          type: "text",
          text: expect.stringMatching(/^<selection [^>]+>\n.*\n<\/selection>$/),
        },
      ],
    });
    expect(JSON.stringify(call.prompt[1])).toContain(selection.context);
    expect(call.tools ?? []).toEqual([]);
  });

  it("sends a whole multiline passage to the model", async () => {
    const model = createFakeStreamingModel("The components work together.");
    getAiModelMock.mockReturnValue(model);
    const { streamSelectionExplanation } = await import(
      "@/features/assistant/selection-explanation"
    );
    const selection = {
      text: "A passage describes how different parts of a system interact with each other.\nIt explains the implications of changing one of those parts.",
      context: "Nearby paragraph",
    };
    const result = await streamSelectionExplanation({
      selection,
    });
    expect(readStreamedText(await result.response.text())).toBe(
      "The components work together.",
    );
    expect(JSON.stringify(model.doStreamCalls[0]?.prompt.at(-1))).toContain(
      selection.text.split("\n")[1],
    );
    expect(JSON.stringify(model.doStreamCalls[0]?.prompt[0])).not.toContain(
      selection.context,
    );
  });
});

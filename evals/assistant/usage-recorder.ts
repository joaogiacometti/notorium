import type { LanguageModelMiddleware } from "ai";

export interface ModelUsage {
  modelCalls: number;
  inputTokens: number;
  outputTokens: number;
  /** USD reported by OpenRouter; null when a model call did not report it. */
  cost: number | null;
}

const emptyUsage = (): ModelUsage => ({
  modelCalls: 0,
  inputTokens: 0,
  outputTokens: 0,
  cost: 0,
});

let current = emptyUsage();

/** Usage since the previous call; evals in one file run one at a time. */
export function takeModelUsage(): ModelUsage {
  const usage = current;
  current = emptyUsage();
  return usage;
}

type ModelResult = Awaited<
  ReturnType<
    Parameters<
      NonNullable<LanguageModelMiddleware["wrapGenerate"]>
    >[0]["doGenerate"]
  >
>;

function recordUsage(
  usage: ModelResult["usage"],
  providerMetadata: ModelResult["providerMetadata"],
): void {
  const reported = providerMetadata?.openrouter?.usage as
    | { cost?: number }
    | undefined;
  const cost = reported?.cost ?? null;
  current.modelCalls += 1;
  current.inputTokens += usage.inputTokens.total ?? 0;
  current.outputTokens += usage.outputTokens.total ?? 0;
  current.cost =
    current.cost === null || cost === null ? null : current.cost + cost;
}

export const recordUsageMiddleware: LanguageModelMiddleware = {
  wrapGenerate: async ({ doGenerate }) => {
    const result = await doGenerate();
    recordUsage(result.usage, result.providerMetadata);
    return result;
  },
  wrapStream: async ({ doStream }) => {
    const { stream, ...rest } = await doStream();
    return {
      ...rest,
      stream: stream.pipeThrough(
        new TransformStream({
          transform(part, controller) {
            if (part.type === "finish") {
              recordUsage(part.usage, part.providerMetadata);
            }
            controller.enqueue(part);
          },
        }),
      ),
    };
  },
};

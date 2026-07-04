import { describe, expect, it } from "vitest";
import { OpenAIProvider } from "./OpenAIProvider.js";

/** LLMProvider.resolveModel returns the SDK-wide `LanguageModel` union (so it
 * plugs straight into `streamText({ model })`), which includes a bare
 * model-id-string branch — narrow to the object shape to inspect `modelId`
 * in these tests. */
function modelIdOf(model: unknown): string {
  return (model as { modelId: string }).modelId;
}

describe("OpenAIProvider", () => {
  it("has id 'openai'", () => {
    const provider = new OpenAIProvider("sk-test");
    expect(provider.id).toBe("openai");
  });

  it("resolveModel returns a model descriptor for the requested modelId", () => {
    const provider = new OpenAIProvider("sk-test");

    const model = provider.resolveModel("gpt-4o");

    expect(modelIdOf(model)).toBe("gpt-4o");
  });

  it("resolveModel returns a fresh descriptor per call for different modelIds", () => {
    const provider = new OpenAIProvider("sk-test");

    expect(modelIdOf(provider.resolveModel("gpt-4o"))).toBe("gpt-4o");
    expect(modelIdOf(provider.resolveModel("gpt-4o-mini"))).toBe("gpt-4o-mini");
  });
});

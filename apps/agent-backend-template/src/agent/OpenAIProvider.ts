import { createOpenAI, type OpenAIProvider as OpenAIClient } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";
import type { LLMProvider } from "./LLMProvider.js";

export class OpenAIProvider implements LLMProvider {
  readonly id = "openai";
  private readonly client: OpenAIClient;

  constructor(apiKey: string) {
    this.client = createOpenAI({ apiKey });
  }

  resolveModel(modelId: string): LanguageModel {
    return this.client(modelId);
  }
}

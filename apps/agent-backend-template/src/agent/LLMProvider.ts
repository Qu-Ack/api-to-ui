import type { LanguageModel } from "ai";

/**
 * Abstraction over "which LLM provider/SDK actually answers this request".
 * VercelAiSdkAgentBackend is looked up by `id` (matching
 * ToolSetModelConfig.provider) rather than hardcoding a single provider, so
 * adding support for another provider later is purely additive: implement
 * this interface and include it in the array passed to the backend.
 */
export interface LLMProvider {
  readonly id: string;
  resolveModel(modelId: string): LanguageModel;
}

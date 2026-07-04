import type { AgentEvent } from "./types.js";

/**
 * Translates a single native stream part from some model SDK into zero or
 * more of our own AgentEvents. Kept generic over the source part type so a
 * new SDK's adapter can be added without touching AgentBackend or the
 * server/transport layer.
 */
export interface EventStreamAdapter<TSourcePart> {
  adapt(part: TSourcePart): AgentEvent[];
}

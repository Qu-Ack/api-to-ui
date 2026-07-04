/**
 * The transport layer for a deployed agent backend. Kept as an interface so
 * alternative transports (e.g. a long-lived WebSocket/RPC server) can be
 * added later without changing how the template wires state-fetching and
 * tool-set construction together.
 *
 * Deliberately minimal at this stage: the actual "pass input state, get
 * output state" agent loop and its endpoints are out of scope for this
 * task. `start()`/`stop()` are enough to prove the fetch -> ToolSet wiring
 * works end to end (see RestAgentServer's `/health`).
 */
export interface AgentServer {
  start(): Promise<void>;
  stop(): Promise<void>;
}

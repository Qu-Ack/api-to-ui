/**
 * Translates a single native event/part from some source (e.g. a model SDK's
 * stream) into zero or more target events. Generic over both the source and
 * target type -- not hardcoded to AgentEvent as the target -- so this same
 * shape could translate into a different target protocol later without
 * changing the interface itself.
 */
export interface EventAdapter<TSource, TTarget> {
  adapt(event: TSource): TTarget[];
}

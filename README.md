# api-to-ui — refactor

This branch is a clean slate for the architectural refactor: splitting the
project into a dedicated execution engine and a thin, replaceable frontend,
with a separate control-plane service handling auth, database operations,
OpenAPI spec parsing, and `AgentState` construction/persistence.

Nothing here yet — this is the initial scaffold commit. The history on
`main` remains available for reference during the migration.

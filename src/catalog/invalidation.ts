/**
 * Manual invalidation map — the single source of truth for which resource tags
 * each API operation touches.
 *
 * Read operations list the tags their data belongs to; these tags are stored in
 * SlotDataState.resourceTags when the slot is populated.
 *
 * Write operations (mutations) list the tags they invalidate; when a mutation
 * completes, every slot whose resourceTags overlaps the mutation's tags is
 * fast-path refreshed.
 *
 * To add a new API:
 *   1. Add its operationId here with the appropriate resource tags.
 *   2. No other files need changing — the agent and refresher pick this up automatically.
 */
export const INVALIDATION_MAP: Record<string, string[]> = {
  // ── Todos API ───────────────────────────────────────────────────────────────
  listTodos:   ["todos"],
  getTodoById: ["todos"],
  createTodo:  ["todos"],
  updateTodo:  ["todos"],
  deleteTodo:  ["todos"],

  // ── E-Commerce API ──────────────────────────────────────────────────────────
  listProducts:      ["products"],
  getProduct:        ["products"],
  createProduct:     ["products", "analytics"],
  updateProduct:     ["products", "analytics"],
  deleteProduct:     ["products", "analytics"],

  listCustomers:     ["customers"],
  getCustomer:       ["customers"],
  createCustomer:    ["customers"],

  listOrders:        ["orders"],
  getOrder:          ["orders"],
  createOrder:       ["orders", "customers", "analytics"],
  updateOrderStatus: ["orders", "analytics"],

  getAnalytics:      ["analytics"],

  // ── SaaS Analytics API ───────────────────────────────────────────────────────
  getBusinessSummary: ["analytics"],
  getMrrHistory:      ["analytics"],
  listAccounts:       ["accounts"],
  getAccount:         ["accounts"],
  getChurnAnalysis:   ["analytics", "accounts"],
  listSupportTickets: ["support"],
  getFeatureAdoption: ["analytics"],
  getNpsResponses:    ["analytics"],
  getSignupFunnel:    ["analytics"],
  getRevenueByPlan:   ["analytics"],
  getActiveUsers:     ["users"],
  getErrorLog:        ["analytics"],
};

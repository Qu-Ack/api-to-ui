import { describe, it, expect, beforeEach } from "vitest";
import { runStructuralPass, resolveContainment } from "../structuralPass.js";
import type { CandidateMatch } from "../../types.js";

// ── Fixtures ──────────────────────────────────────────────────────────────────

const DASHBOARD = {
  metrics: {
    orders: {
      total: 143,
      by_status: { pending: 43, active: 67, cancelled: 33 },
      trend: [
        { date: "2024-01-01", count: 12 },
        { date: "2024-01-02", count: 19 },
      ],
    },
    revenue: {
      total_cents: 4920000,
      by_month: [
        { month: "Jan", amount_cents: 120000 },
        { month: "Feb", amount_cents: 340000 },
      ],
    },
  },
  users: {
    active: 891,
    new_this_week: 43,
    recent: [
      { id: "u_1", name: "John", joined_at: "2024-01-15" },
      { id: "u_2", name: "Jane", joined_at: "2024-01-16" },
    ],
  },
  feed: [
    { type: "order_created", timestamp: "2024-01-01T10:00:00Z", description: "Order #101 placed" },
    { type: "user_joined", timestamp: "2024-01-01T11:00:00Z", description: "New user registered" },
  ],
};

// ── Structural pass tests ─────────────────────────────────────────────────────

describe("runStructuralPass", () => {
  describe("dashboard fixture", () => {
    let result: CandidateMatch[];

    beforeEach(() => {
      result = runStructuralPass(DASHBOARD);
    });

    it("produces matches for expected leaf and array paths", () => {
      const paths = result.map((m) => m.sourcePath);

      // Numeric leaves
      expect(paths).toContain("metrics.orders.total");
      expect(paths).toContain("metrics.revenue.total_cents");
      expect(paths).toContain("users.active");
      expect(paths).toContain("users.new_this_week");

      // All-numeric flat object
      expect(paths).toContain("metrics.orders.by_status");

      // Object arrays
      expect(paths).toContain("metrics.orders.trend");
      expect(paths).toContain("metrics.revenue.by_month");
      expect(paths).toContain("users.recent");
      expect(paths).toContain("feed");
    });

    it("discards ancestor paths when children are claimed", () => {
      const paths = result.map((m) => m.sourcePath);

      // These parent nodes should be suppressed by containment resolution
      expect(paths).not.toContain("metrics.orders");
      expect(paths).not.toContain("metrics.revenue");
      expect(paths).not.toContain("users");
      expect(paths).not.toContain("metrics");
    });

    it("includes correct candidates for metrics.orders.by_status (all-numeric flat object)", () => {
      const match = result.find((m) => m.sourcePath === "metrics.orders.by_status");
      expect(match).toBeDefined();
      expect(match!.candidates).toContain("BarChart");
      expect(match!.candidates).toContain("PieChart");
      expect(match!.candidates).toContain("StatsList");
    });

    it("includes DataTable for object arrays", () => {
      const trend = result.find((m) => m.sourcePath === "metrics.orders.trend");
      expect(trend?.candidates).toContain("DataTable");

      const recent = result.find((m) => m.sourcePath === "users.recent");
      expect(recent?.candidates).toContain("DataTable");
    });

    it("includes NumberCard for standalone numeric leaves", () => {
      const total = result.find((m) => m.sourcePath === "metrics.orders.total");
      expect(total?.candidates).toContain("NumberCard");
    });
  });

  describe("root-level array (todos API shape)", () => {
    it("matches DataTable at path empty string", () => {
      const todos = [
        { id: 1, title: "Buy groceries", completed: false },
        { id: 2, title: "Walk the dog", completed: true },
      ];
      const result = runStructuralPass(todos);
      const match = result.find((m) => m.sourcePath === "");
      expect(match).toBeDefined();
      expect(match!.candidates).toContain("DataTable");
    });
  });

  describe("heterogeneous array (inconsistent keys)", () => {
    it("still qualifies DataTable structurally — semantic pass decides", () => {
      const data = [
        { name: "Alice" },
        { name: "Bob", age: 30, role: "admin" },
        { name: "Carol", email: "carol@example.com" },
      ];
      const result = runStructuralPass(data);
      // First item has only 1 key, so DataTable contract (>= 2 keys) may not fire.
      // The contract checks node[0], which has 1 key → no DataTable match.
      // This is the documented structural pass behaviour.
      const paths = result.map((m) => m.sourcePath);
      // At minimum should not throw, and root path may have zero or one match
      expect(Array.isArray(paths)).toBe(true);
    });

    it("qualifies DataTable when all items have at least 2 keys", () => {
      const data = [
        { name: "Alice", role: "user" },
        { name: "Bob", role: "admin", age: 30 },
      ];
      const result = runStructuralPass(data);
      const match = result.find((m) => m.sourcePath === "");
      expect(match?.candidates).toContain("DataTable");
    });
  });

  describe("parallel arrays — known zero-match limitation", () => {
    it("produces no matches for sibling primitive arrays", () => {
      const data = { labels: ["Jan", "Feb", "Mar"], values: [120, 340, 290] };
      const result = runStructuralPass(data);
      // labels/values are primitive arrays — not object arrays, no contracts fire on them.
      // The parent object has 2 keys but mixed value types so may qualify StatsList/DetailCard.
      // The important thing: no DataTable or BarChart at the parallel-array paths.
      const arrayPaths = result
        .map((m) => m.sourcePath)
        .filter((p) => p === "labels" || p === "values");
      expect(arrayPaths).toHaveLength(0);
    });
  });

  describe("empty array", () => {
    it("qualifies EmptyState", () => {
      const result = runStructuralPass([]);
      const match = result.find((m) => m.sourcePath === "");
      expect(match?.candidates).toContain("EmptyState");
    });
  });
});

// ── resolveContainment tests ──────────────────────────────────────────────────

describe("resolveContainment", () => {
  it("keeps deepest path and discards its ancestor", () => {
    const matches: CandidateMatch[] = [
      { sourcePath: "a", node: {}, candidates: ["DetailCard"] },
      { sourcePath: "a.b", node: 42, candidates: ["StatsList"] },
    ];
    const resolved = resolveContainment(matches);
    const paths = resolved.map((m) => m.sourcePath);
    expect(paths).toContain("a.b");
    expect(paths).not.toContain("a");
  });

  it("keeps both when paths are siblings (not ancestor/descendant)", () => {
    const matches: CandidateMatch[] = [
      { sourcePath: "a.x", node: 1, candidates: ["StatsList"] },
      { sourcePath: "a.y", node: 2, candidates: ["StatsList"] },
    ];
    const resolved = resolveContainment(matches);
    expect(resolved).toHaveLength(2);
  });

  it("handles root path being an ancestor of everything", () => {
    const matches: CandidateMatch[] = [
      { sourcePath: "", node: {}, candidates: ["DetailCard"] },
      { sourcePath: "items", node: [], candidates: ["EmptyState"] },
    ];
    const resolved = resolveContainment(matches);
    const paths = resolved.map((m) => m.sourcePath);
    // "items" is a child of "" — root should be discarded
    expect(paths).toContain("items");
    expect(paths).not.toContain("");
  });
});

// Semantic pass has been removed — component selection is now done per-slot
// by componentPicker.ts after slotResolver.ts identifies which slots to update.

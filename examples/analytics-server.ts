/**
 * SaaS Business Intelligence API — in-memory server.
 * Implements every operationId declared in examples/analytics.yaml.
 *
 * All seed data is deterministic — no Math.random() — so the Director
 * sees a consistent shape on every run.
 *
 * Usage:
 *   npx tsx examples/analytics-server.ts
 *   # → http://localhost:4001
 */

import express, { type Request, type Response } from "express";

const app = express();
app.use(express.json());

// ── Types ─────────────────────────────────────────────────────────────────────

type Plan = "starter" | "growth" | "enterprise";
type ChurnRisk = "low" | "medium" | "high";
type TicketStatus = "open" | "in_progress" | "resolved" | "closed";
type TicketPriority = "low" | "medium" | "high" | "critical";
type NpsCategory = "promoter" | "passive" | "detractor";
type ErrorStatus = "open" | "investigating" | "resolved";

interface Account {
  id: string;
  name: string;
  plan: Plan;
  mrr: number;
  seats: number;
  country: string;
  healthScore: number;
  churnRisk: ChurnRisk;
  joinedAt: string;
}

interface SupportTicket {
  id: string;
  accountId: string;
  accountName: string;
  priority: TicketPriority;
  status: TicketStatus;
  category: string;
  subject: string;
  createdAt: string;
  resolvedAt: string | null;
  resolutionHours: number | null;
}

interface NpsResponse {
  id: string;
  score: number;
  category: NpsCategory;
  verbatim: string;
  respondent: string;
  accountName: string;
  submittedAt: string;
}

interface ChurnRecord {
  accountId: string;
  name: string;
  plan: Plan;
  mrr: number;
  churnReason: string;
  churnedAt: string;
  tenure: number;
}

// ── Seed data ─────────────────────────────────────────────────────────────────

const accounts: Account[] = [
  { id: "a01", name: "Acme Corp",          plan: "enterprise", mrr: 2400, seats: 45, country: "US",  healthScore: 87, churnRisk: "low",    joinedAt: "2022-03-15T00:00:00Z" },
  { id: "a02", name: "Bright Systems",     plan: "growth",     mrr: 799,  seats: 12, country: "UK",  healthScore: 62, churnRisk: "medium", joinedAt: "2022-07-20T00:00:00Z" },
  { id: "a03", name: "CloudNine SRL",      plan: "growth",     mrr: 799,  seats: 8,  country: "IT",  healthScore: 91, churnRisk: "low",    joinedAt: "2022-11-01T00:00:00Z" },
  { id: "a04", name: "DevStream Inc",      plan: "enterprise", mrr: 3200, seats: 60, country: "US",  healthScore: 78, churnRisk: "low",    joinedAt: "2021-09-10T00:00:00Z" },
  { id: "a05", name: "EchoMark",           plan: "starter",    mrr: 149,  seats: 3,  country: "CA",  healthScore: 44, churnRisk: "high",   joinedAt: "2023-05-12T00:00:00Z" },
  { id: "a06", name: "Forte Analytics",   plan: "growth",     mrr: 799,  seats: 10, country: "DE",  healthScore: 80, churnRisk: "low",    joinedAt: "2022-12-03T00:00:00Z" },
  { id: "a07", name: "GridLogic",         plan: "starter",    mrr: 149,  seats: 2,  country: "AU",  healthScore: 55, churnRisk: "medium", joinedAt: "2023-08-19T00:00:00Z" },
  { id: "a08", name: "Helix Labs",        plan: "enterprise", mrr: 5500, seats: 90, country: "US",  healthScore: 95, churnRisk: "low",    joinedAt: "2020-06-01T00:00:00Z" },
  { id: "a09", name: "Igloo Software",    plan: "growth",     mrr: 799,  seats: 11, country: "CA",  healthScore: 40, churnRisk: "high",   joinedAt: "2023-02-14T00:00:00Z" },
  { id: "a10", name: "JumpScale",         plan: "starter",    mrr: 149,  seats: 4,  country: "US",  healthScore: 70, churnRisk: "low",    joinedAt: "2023-09-25T00:00:00Z" },
  { id: "a11", name: "KineticHQ",         plan: "growth",     mrr: 799,  seats: 9,  country: "FR",  healthScore: 66, churnRisk: "medium", joinedAt: "2023-01-08T00:00:00Z" },
  { id: "a12", name: "LumaPath",          plan: "enterprise", mrr: 2400, seats: 38, country: "US",  healthScore: 82, churnRisk: "low",    joinedAt: "2021-11-22T00:00:00Z" },
  { id: "a13", name: "MetaSift",          plan: "starter",    mrr: 149,  seats: 2,  country: "IN",  healthScore: 35, churnRisk: "high",   joinedAt: "2024-01-15T00:00:00Z" },
  { id: "a14", name: "NimbusTech",        plan: "growth",     mrr: 799,  seats: 14, country: "SG",  healthScore: 74, churnRisk: "low",    joinedAt: "2022-05-30T00:00:00Z" },
  { id: "a15", name: "Optic Systems",     plan: "enterprise", mrr: 4100, seats: 75, country: "UK",  healthScore: 89, churnRisk: "low",    joinedAt: "2021-04-17T00:00:00Z" },
  { id: "a16", name: "Pivot Studio",      plan: "growth",     mrr: 799,  seats: 7,  country: "NL",  healthScore: 58, churnRisk: "medium", joinedAt: "2023-06-09T00:00:00Z" },
  { id: "a17", name: "Quantum Works",     plan: "starter",    mrr: 149,  seats: 1,  country: "US",  healthScore: 48, churnRisk: "high",   joinedAt: "2024-02-01T00:00:00Z" },
  { id: "a18", name: "RippleBase",        plan: "growth",     mrr: 799,  seats: 13, country: "BR",  healthScore: 77, churnRisk: "low",    joinedAt: "2022-09-14T00:00:00Z" },
  { id: "a19", name: "Signal Corp",       plan: "enterprise", mrr: 6200, seats: 110,country: "US",  healthScore: 93, churnRisk: "low",    joinedAt: "2019-12-01T00:00:00Z" },
  { id: "a20", name: "Terrain Data",      plan: "growth",     mrr: 799,  seats: 6,  country: "ES",  healthScore: 61, churnRisk: "medium", joinedAt: "2023-03-28T00:00:00Z" },
  { id: "a21", name: "Uplift AI",         plan: "enterprise", mrr: 3800, seats: 55, country: "US",  healthScore: 85, churnRisk: "low",    joinedAt: "2021-07-05T00:00:00Z" },
  { id: "a22", name: "VaultNet",          plan: "starter",    mrr: 149,  seats: 3,  country: "JP",  healthScore: 52, churnRisk: "medium", joinedAt: "2023-11-11T00:00:00Z" },
  { id: "a23", name: "Westend Labs",      plan: "growth",     mrr: 799,  seats: 10, country: "US",  healthScore: 69, churnRisk: "low",    joinedAt: "2022-08-22T00:00:00Z" },
  { id: "a24", name: "Xero Dynamics",     plan: "enterprise", mrr: 2800, seats: 42, country: "AU",  healthScore: 76, churnRisk: "low",    joinedAt: "2022-01-10T00:00:00Z" },
  { id: "a25", name: "YieldSoft",         plan: "growth",     mrr: 799,  seats: 8,  country: "KR",  healthScore: 83, churnRisk: "low",    joinedAt: "2022-06-16T00:00:00Z" },
];

const supportTickets: SupportTicket[] = [
  { id: "t001", accountId: "a02", accountName: "Bright Systems",  priority: "high",     status: "open",        category: "bug",             subject: "Dashboard fails to load after SSO login",              createdAt: "2024-06-20T09:15:00Z", resolvedAt: null,                      resolutionHours: null },
  { id: "t002", accountId: "a05", accountName: "EchoMark",        priority: "medium",   status: "in_progress", category: "billing",         subject: "Invoice shows wrong seat count",                       createdAt: "2024-06-18T14:30:00Z", resolvedAt: null,                      resolutionHours: null },
  { id: "t003", accountId: "a08", accountName: "Helix Labs",      priority: "low",      status: "resolved",    category: "feature-request", subject: "Export data as CSV from timeline view",                createdAt: "2024-06-10T11:00:00Z", resolvedAt: "2024-06-14T16:00:00Z",    resolutionHours: 101 },
  { id: "t004", accountId: "a09", accountName: "Igloo Software",  priority: "critical", status: "open",        category: "bug",             subject: "API rate limit errors on bulk import endpoint",        createdAt: "2024-06-22T07:45:00Z", resolvedAt: null,                      resolutionHours: null },
  { id: "t005", accountId: "a01", accountName: "Acme Corp",       priority: "medium",   status: "resolved",    category: "onboarding",      subject: "SAML configuration guide is outdated",                 createdAt: "2024-06-05T10:00:00Z", resolvedAt: "2024-06-07T12:00:00Z",    resolutionHours: 50 },
  { id: "t006", accountId: "a13", accountName: "MetaSift",        priority: "high",     status: "open",        category: "bug",             subject: "Charts not rendering in Firefox 126",                  createdAt: "2024-06-21T16:20:00Z", resolvedAt: null,                      resolutionHours: null },
  { id: "t007", accountId: "a15", accountName: "Optic Systems",   priority: "low",      status: "closed",      category: "feature-request", subject: "Add dark mode support",                                createdAt: "2024-05-30T09:00:00Z", resolvedAt: "2024-06-03T09:00:00Z",    resolutionHours: 96 },
  { id: "t008", accountId: "a11", accountName: "KineticHQ",       priority: "medium",   status: "in_progress", category: "bug",             subject: "Webhook events arriving out of order",                 createdAt: "2024-06-19T13:00:00Z", resolvedAt: null,                      resolutionHours: null },
  { id: "t009", accountId: "a04", accountName: "DevStream Inc",   priority: "low",      status: "resolved",    category: "onboarding",      subject: "Need help configuring custom domain",                  createdAt: "2024-06-08T15:00:00Z", resolvedAt: "2024-06-09T11:00:00Z",    resolutionHours: 20 },
  { id: "t010", accountId: "a17", accountName: "Quantum Works",   priority: "high",     status: "open",        category: "billing",         subject: "Charged twice for last month",                         createdAt: "2024-06-23T08:00:00Z", resolvedAt: null,                      resolutionHours: null },
  { id: "t011", accountId: "a19", accountName: "Signal Corp",     priority: "critical", status: "resolved",    category: "bug",             subject: "Data export producing corrupted ZIP files",            createdAt: "2024-06-15T06:30:00Z", resolvedAt: "2024-06-15T14:30:00Z",    resolutionHours: 8 },
  { id: "t012", accountId: "a06", accountName: "Forte Analytics", priority: "medium",   status: "closed",      category: "feature-request", subject: "Support for Slack notifications on alerts",             createdAt: "2024-05-20T10:00:00Z", resolvedAt: "2024-05-28T10:00:00Z",    resolutionHours: 192 },
  { id: "t013", accountId: "a16", accountName: "Pivot Studio",    priority: "high",     status: "in_progress", category: "bug",             subject: "User permissions not syncing after role change",        createdAt: "2024-06-20T17:00:00Z", resolvedAt: null,                      resolutionHours: null },
  { id: "t014", accountId: "a21", accountName: "Uplift AI",       priority: "low",      status: "resolved",    category: "onboarding",      subject: "Walkthrough video links are broken",                   createdAt: "2024-06-12T09:30:00Z", resolvedAt: "2024-06-12T15:00:00Z",    resolutionHours: 5.5 },
  { id: "t015", accountId: "a07", accountName: "GridLogic",       priority: "medium",   status: "open",        category: "billing",         subject: "Downgrade request not reflected on next invoice",      createdAt: "2024-06-22T11:00:00Z", resolvedAt: null,                      resolutionHours: null },
];

const npsResponses: NpsResponse[] = [
  { id: "n01", score: 10, category: "promoter",  verbatim: "Absolutely love the product. Our team's productivity doubled.",             respondent: "Sarah K.",   accountName: "Helix Labs",      submittedAt: "2024-06-20T10:00:00Z" },
  { id: "n02", score: 9,  category: "promoter",  verbatim: "Best BI tool we've tried. Setup was surprisingly fast.",                   respondent: "James M.",   accountName: "Signal Corp",     submittedAt: "2024-06-19T14:30:00Z" },
  { id: "n03", score: 4,  category: "detractor", verbatim: "Too many bugs in the dashboard. Customer support takes days to respond.",   respondent: "Lena B.",    accountName: "Igloo Software",  submittedAt: "2024-06-18T09:15:00Z" },
  { id: "n04", score: 7,  category: "passive",   verbatim: "Good enough, but the mobile app needs serious work.",                      respondent: "Carlos R.",  accountName: "Forte Analytics", submittedAt: "2024-06-17T16:00:00Z" },
  { id: "n05", score: 10, category: "promoter",  verbatim: "Data exports are blazing fast. Exactly what we needed.",                   respondent: "Aisha T.",   accountName: "Acme Corp",       submittedAt: "2024-06-16T11:00:00Z" },
  { id: "n06", score: 2,  category: "detractor", verbatim: "Pricing is way too high for what you get at the starter tier.",            respondent: "Tom H.",     accountName: "EchoMark",        submittedAt: "2024-06-15T08:45:00Z" },
  { id: "n07", score: 8,  category: "passive",   verbatim: "Solid product. Would like better Salesforce integration.",                  respondent: "Priya N.",   accountName: "Optic Systems",   submittedAt: "2024-06-14T13:20:00Z" },
  { id: "n08", score: 9,  category: "promoter",  verbatim: "We switched from a competitor and have not looked back.",                  respondent: "Marco F.",   accountName: "CloudNine SRL",   submittedAt: "2024-06-13T15:00:00Z" },
  { id: "n09", score: 5,  category: "detractor", verbatim: "Reporting features are limited. Need more filter options.",                respondent: "Dana W.",    accountName: "KineticHQ",       submittedAt: "2024-06-12T10:30:00Z" },
  { id: "n10", score: 9,  category: "promoter",  verbatim: "Onboarding was smooth. The docs are excellent.",                           respondent: "Erik S.",    accountName: "DevStream Inc",   submittedAt: "2024-06-11T09:00:00Z" },
  { id: "n11", score: 7,  category: "passive",   verbatim: "Works well for our use case. A few rough edges in the UI.",               respondent: "Yuki O.",    accountName: "YieldSoft",       submittedAt: "2024-06-10T14:00:00Z" },
  { id: "n12", score: 3,  category: "detractor", verbatim: "Keeps logging me out. Very frustrating when reviewing long dashboards.",   respondent: "Neil P.",    accountName: "MetaSift",        submittedAt: "2024-06-09T11:45:00Z" },
  { id: "n13", score: 10, category: "promoter",  verbatim: "Our CFO loves the MRR breakdowns. This replaced three spreadsheets.",      respondent: "Sophie L.",  accountName: "LumaPath",        submittedAt: "2024-06-08T16:30:00Z" },
  { id: "n14", score: 8,  category: "passive",   verbatim: "Generally happy. Wish there was a CLI for bulk operations.",               respondent: "Adam C.",    accountName: "NimbusTech",      submittedAt: "2024-06-07T10:00:00Z" },
  { id: "n15", score: 6,  category: "detractor", verbatim: "Too many clicks to get to the data I need daily.",                        respondent: "Mei X.",     accountName: "Terrain Data",    submittedAt: "2024-06-06T13:15:00Z" },
];

const churnRecords: ChurnRecord[] = [
  { accountId: "cx1", name: "BlueWave Ltd",    plan: "starter",    mrr: 149,  churnReason: "price",            churnedAt: "2024-05-10T00:00:00Z", tenure: 92  },
  { accountId: "cx2", name: "Fern Digital",    plan: "growth",     mrr: 799,  churnReason: "missing features", churnedAt: "2024-05-18T00:00:00Z", tenure: 187 },
  { accountId: "cx3", name: "IronBridge Co",   plan: "enterprise", mrr: 2400, churnReason: "budget cuts",      churnedAt: "2024-06-01T00:00:00Z", tenure: 420 },
  { accountId: "cx4", name: "Juniper Labs",    plan: "starter",    mrr: 149,  churnReason: "no longer needed", churnedAt: "2024-06-08T00:00:00Z", tenure: 55  },
  { accountId: "cx5", name: "Marble Tech",     plan: "growth",     mrr: 799,  churnReason: "switched to competitor", churnedAt: "2024-06-14T00:00:00Z", tenure: 302 },
  { accountId: "cx6", name: "NorthStar Data",  plan: "starter",    mrr: 149,  churnReason: "price",            churnedAt: "2024-06-19T00:00:00Z", tenure: 38  },
  { accountId: "cx7", name: "Oxide Systems",   plan: "growth",     mrr: 799,  churnReason: "poor support experience", churnedAt: "2024-06-22T00:00:00Z", tenure: 215 },
];

// ── MRR history — 12 months of deterministic data ────────────────────────────

const mrrHistory = [
  { month: "2023-07", mrr: 24800, newMrr: 2100, expansionMrr: 600,  churnedMrr: 950,  netNewMrr: 1750  },
  { month: "2023-08", mrr: 26900, newMrr: 2600, expansionMrr: 800,  churnedMrr: 1100, netNewMrr: 2300  },
  { month: "2023-09", mrr: 28700, newMrr: 2200, expansionMrr: 700,  churnedMrr: 1100, netNewMrr: 1800  },
  { month: "2023-10", mrr: 30500, newMrr: 2400, expansionMrr: 900,  churnedMrr: 1500, netNewMrr: 1800  },
  { month: "2023-11", mrr: 32400, newMrr: 2800, expansionMrr: 400,  churnedMrr: 1300, netNewMrr: 1900  },
  { month: "2023-12", mrr: 34200, newMrr: 2300, expansionMrr: 1100, churnedMrr: 1600, netNewMrr: 1800  },
  { month: "2024-01", mrr: 35900, newMrr: 2500, expansionMrr: 800,  churnedMrr: 1600, netNewMrr: 1700  },
  { month: "2024-02", mrr: 37200, newMrr: 2000, expansionMrr: 1200, churnedMrr: 1900, netNewMrr: 1300  },
  { month: "2024-03", mrr: 39100, newMrr: 3100, expansionMrr: 900,  churnedMrr: 2100, netNewMrr: 1900  },
  { month: "2024-04", mrr: 40800, newMrr: 2700, expansionMrr: 700,  churnedMrr: 1700, netNewMrr: 1700  },
  { month: "2024-05", mrr: 42100, newMrr: 2200, expansionMrr: 500,  churnedMrr: 1400, netNewMrr: 1300  },
  { month: "2024-06", mrr: 43800, newMrr: 2900, expansionMrr: 1100, churnedMrr: 2300, netNewMrr: 1700  },
];

// ── Feature adoption ──────────────────────────────────────────────────────────

const featureAdoption = [
  { feature: "Dashboard",          accountsUsing: 25, totalUsageCount: 4820, adoptionRate: 100, avgUsagePerAccount: 192.8 },
  { feature: "Reports",            accountsUsing: 22, totalUsageCount: 1940, adoptionRate: 88,  avgUsagePerAccount: 88.2  },
  { feature: "Data Export",        accountsUsing: 20, totalUsageCount: 740,  adoptionRate: 80,  avgUsagePerAccount: 37.0  },
  { feature: "Alerts",             accountsUsing: 17, totalUsageCount: 1120, adoptionRate: 68,  avgUsagePerAccount: 65.9  },
  { feature: "API Access",         accountsUsing: 15, totalUsageCount: 9300, adoptionRate: 60,  avgUsagePerAccount: 620.0 },
  { feature: "Team Management",    accountsUsing: 14, totalUsageCount: 380,  adoptionRate: 56,  avgUsagePerAccount: 27.1  },
  { feature: "Custom Dashboards",  accountsUsing: 12, totalUsageCount: 560,  adoptionRate: 48,  avgUsagePerAccount: 46.7  },
  { feature: "Scheduled Reports",  accountsUsing: 10, totalUsageCount: 210,  adoptionRate: 40,  avgUsagePerAccount: 21.0  },
  { feature: "Webhooks",           accountsUsing: 8,  totalUsageCount: 4400, adoptionRate: 32,  avgUsagePerAccount: 550.0 },
  { feature: "SSO / SAML",         accountsUsing: 7,  totalUsageCount: 890,  adoptionRate: 28,  avgUsagePerAccount: 127.1 },
  { feature: "Audit Log",          accountsUsing: 6,  totalUsageCount: 140,  adoptionRate: 24,  avgUsagePerAccount: 23.3  },
  { feature: "White Labelling",    accountsUsing: 3,  totalUsageCount: 55,   adoptionRate: 12,  avgUsagePerAccount: 18.3  },
];

// ── Signup funnel ─────────────────────────────────────────────────────────────

const signupFunnel = [
  { stage: "Visited Landing Page", visitors: 18400, converted: 3680, dropoffPct: 80.0 },
  { stage: "Started Signup",       visitors: 3680,  converted: 2210, dropoffPct: 39.9 },
  { stage: "Email Verified",       visitors: 2210,  converted: 1990, dropoffPct: 10.0 },
  { stage: "Profile Completed",    visitors: 1990,  converted: 1640, dropoffPct: 17.6 },
  { stage: "First Dashboard",      visitors: 1640,  converted: 1180, dropoffPct: 28.0 },
  { stage: "Invited a Teammate",   visitors: 1180,  converted: 720,  dropoffPct: 39.0 },
  { stage: "Converted to Paid",    visitors: 720,   converted: 310,  dropoffPct: 56.9 },
];

// ── Revenue by plan ───────────────────────────────────────────────────────────

const revenueByPlan = [
  { plan: "starter",    accounts: 8,  totalMrr: 1192,  avgMrr: 149,  churnRate: 8.2 },
  { plan: "growth",     accounts: 11, totalMrr: 8789,  avgMrr: 799,  churnRate: 4.1 },
  { plan: "enterprise", accounts: 6,  totalMrr: 22200, avgMrr: 3700, churnRate: 1.5 },
];

// ── Active users ──────────────────────────────────────────────────────────────

const activeUsers = [
  { id: "u01", name: "Aisha Taylor",    email: "aisha@acmecorp.com",      accountName: "Acme Corp",       role: "admin",  lastLoginAt: "2024-06-23T08:30:00Z", actionsLast30d: 482, loginStreak: 21 },
  { id: "u02", name: "Erik Svensson",   email: "erik@devstream.io",       accountName: "DevStream Inc",   role: "admin",  lastLoginAt: "2024-06-23T07:00:00Z", actionsLast30d: 415, loginStreak: 18 },
  { id: "u03", name: "Sophie Laurent",  email: "sophie@lumapath.fr",      accountName: "LumaPath",        role: "editor", lastLoginAt: "2024-06-23T09:15:00Z", actionsLast30d: 398, loginStreak: 30 },
  { id: "u04", name: "James Morrison",  email: "james@signalcorp.com",    accountName: "Signal Corp",     role: "admin",  lastLoginAt: "2024-06-22T17:45:00Z", actionsLast30d: 374, loginStreak: 25 },
  { id: "u05", name: "Priya Nair",      email: "priya@opticsystems.co.uk",accountName: "Optic Systems",   role: "editor", lastLoginAt: "2024-06-23T10:00:00Z", actionsLast30d: 341, loginStreak: 14 },
  { id: "u06", name: "Marco Ferrari",   email: "marco@cloudnine.it",      accountName: "CloudNine SRL",   role: "admin",  lastLoginAt: "2024-06-22T11:30:00Z", actionsLast30d: 319, loginStreak: 22 },
  { id: "u07", name: "Yuki Oshiro",     email: "yuki@yieldsoft.kr",       accountName: "YieldSoft",       role: "viewer", lastLoginAt: "2024-06-23T06:45:00Z", actionsLast30d: 288, loginStreak: 11 },
  { id: "u08", name: "Dana Wolff",      email: "dana@kinetichq.de",       accountName: "KineticHQ",       role: "editor", lastLoginAt: "2024-06-21T14:00:00Z", actionsLast30d: 255, loginStreak: 9  },
  { id: "u09", name: "Adam Chen",       email: "adam@nimbustech.sg",      accountName: "NimbusTech",      role: "admin",  lastLoginAt: "2024-06-23T08:00:00Z", actionsLast30d: 241, loginStreak: 19 },
  { id: "u10", name: "Carlos Ruiz",     email: "carlos@forteanalytics.de",accountName: "Forte Analytics", role: "editor", lastLoginAt: "2024-06-20T16:30:00Z", actionsLast30d: 218, loginStreak: 7  },
];

// ── Error log ─────────────────────────────────────────────────────────────────

const errorLog = [
  { id: "e01", errorCode: "AUTH_TOKEN_EXPIRED",      message: "JWT token expired before refresh",             count: 1420, affectedAccounts: 14, firstSeen: "2024-06-01T00:00:00Z", lastSeen: "2024-06-23T10:00:00Z", status: "investigating" as ErrorStatus },
  { id: "e02", errorCode: "RATE_LIMIT_EXCEEDED",     message: "API rate limit hit on bulk import endpoint",   count: 380,  affectedAccounts: 3,  firstSeen: "2024-06-18T00:00:00Z", lastSeen: "2024-06-23T08:45:00Z", status: "open"          as ErrorStatus },
  { id: "e03", errorCode: "DB_QUERY_TIMEOUT",        message: "Slow query timeout on reports endpoint",       count: 91,   affectedAccounts: 8,  firstSeen: "2024-06-10T00:00:00Z", lastSeen: "2024-06-22T14:00:00Z", status: "investigating" as ErrorStatus },
  { id: "e04", errorCode: "EXPORT_ZIP_CORRUPT",      message: "Data export ZIP file fails integrity check",   count: 22,   affectedAccounts: 5,  firstSeen: "2024-06-15T00:00:00Z", lastSeen: "2024-06-15T14:00:00Z", status: "resolved"      as ErrorStatus },
  { id: "e05", errorCode: "WEBHOOK_DELIVERY_FAILED", message: "Webhook POST to customer URL returned 5xx",    count: 310,  affectedAccounts: 7,  firstSeen: "2024-06-05T00:00:00Z", lastSeen: "2024-06-23T09:30:00Z", status: "open"          as ErrorStatus },
  { id: "e06", errorCode: "SSO_ASSERTION_INVALID",   message: "SAML assertion signature validation failed",   count: 48,   affectedAccounts: 2,  firstSeen: "2024-06-19T00:00:00Z", lastSeen: "2024-06-23T07:15:00Z", status: "open"          as ErrorStatus },
  { id: "e07", errorCode: "CHART_RENDER_TIMEOUT",    message: "Frontend chart render exceeded 5s timeout",    count: 174,  affectedAccounts: 11, firstSeen: "2024-06-12T00:00:00Z", lastSeen: "2024-06-22T19:00:00Z", status: "investigating" as ErrorStatus },
  { id: "e08", errorCode: "INVOICE_DUPLICATE",       message: "Billing service generated duplicate invoice",  count: 4,    affectedAccounts: 4,  firstSeen: "2024-06-22T00:00:00Z", lastSeen: "2024-06-23T00:30:00Z", status: "open"          as ErrorStatus },
];

// ── Routes ────────────────────────────────────────────────────────────────────

app.get("/summary", (_req: Request, res: Response) => {
  const totalMrr = accounts.reduce((s, a) => s + a.mrr, 0);
  const openTickets = supportTickets.filter((t) => t.status === "open" || t.status === "in_progress").length;
  const resolved = supportTickets.filter((t) => t.resolutionHours !== null);
  const avgResolution = resolved.length
    ? Math.round((resolved.reduce((s, t) => s + (t.resolutionHours ?? 0), 0) / resolved.length) * 10) / 10
    : 0;
  const promoters  = npsResponses.filter((n) => n.category === "promoter").length;
  const detractors = npsResponses.filter((n) => n.category === "detractor").length;
  const nps = Math.round(((promoters - detractors) / npsResponses.length) * 100);

  res.json({
    mrr: totalMrr,
    arr: totalMrr * 12,
    activeAccounts: accounts.length,
    trialAccounts: 47,
    trialConversionRate: 43.1,
    monthlyChurnRate: 2.4,
    netRevenueRetention: 108.5,
    npsScore: nps,
    avgRevenuePerAccount: Math.round(totalMrr / accounts.length),
    openSupportTickets: openTickets,
    avgTicketResolutionHours: avgResolution,
  });
});

app.get("/mrr-history", (req: Request, res: Response) => {
  const n = Math.min(parseInt(req.query.months as string) || 12, mrrHistory.length);
  res.json(mrrHistory.slice(-n));
});

app.get("/accounts", (req: Request, res: Response) => {
  let result = [...accounts];
  if (req.query.plan)      result = result.filter((a) => a.plan === req.query.plan);
  if (req.query.churnRisk) result = result.filter((a) => a.churnRisk === req.query.churnRisk);
  res.json(result);
});

app.get("/accounts/:id", (req: Request, res: Response) => {
  const account = accounts.find((a) => a.id === req.params.id);
  if (!account) { res.status(404).json({ error: "Not found" }); return; }

  const openTickets = supportTickets.filter(
    (t) => t.accountId === account.id && (t.status === "open" || t.status === "in_progress")
  ).length;

  res.json({
    ...account,
    activeUsers: Math.floor(account.seats * 0.7),
    featuresUsed: Math.floor(account.healthScore / 12),
    supportTicketsOpen: openTickets,
    lastLoginAt: new Date(Date.now() - Math.floor(account.healthScore * 0.5) * 60 * 60 * 1000).toISOString(),
  });
});

app.get("/churn", (_req: Request, res: Response) => {
  res.json(churnRecords);
});

app.get("/support/tickets", (req: Request, res: Response) => {
  let result = [...supportTickets];
  if (req.query.status)   result = result.filter((t) => t.status === req.query.status);
  if (req.query.priority) result = result.filter((t) => t.priority === req.query.priority);
  res.json(result);
});

app.get("/features/adoption", (_req: Request, res: Response) => {
  res.json(featureAdoption);
});

app.get("/nps", (req: Request, res: Response) => {
  let result = [...npsResponses];
  if (req.query.category) result = result.filter((n) => n.category === req.query.category);
  res.json(result);
});

app.get("/funnel/signup", (_req: Request, res: Response) => {
  res.json(signupFunnel);
});

app.get("/revenue/by-plan", (_req: Request, res: Response) => {
  res.json(revenueByPlan);
});

app.get("/users/active", (req: Request, res: Response) => {
  const limit = Math.min(parseInt(req.query.limit as string) || 25, activeUsers.length);
  res.json(activeUsers.slice(0, limit));
});

app.get("/errors", (req: Request, res: Response) => {
  let result = [...errorLog];
  if (req.query.status) result = result.filter((e) => e.status === req.query.status);
  res.json(result);
});

// ── Start ─────────────────────────────────────────────────────────────────────

const PORT = 4001;
app.listen(PORT, () => {
  console.log(`SaaS Analytics API running at http://localhost:${PORT}`);
  console.log(`Endpoints: summary, mrr-history, accounts, churn, support/tickets,`);
  console.log(`           features/adoption, nps, funnel/signup, revenue/by-plan,`);
  console.log(`           users/active, errors`);
});

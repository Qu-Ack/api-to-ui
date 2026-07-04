/**
 * Blocks outbound requests to private/loopback/metadata addresses.
 * Ported from packages/shared/src/toolset/ssrfGuard.ts (itself ported from
 * the pre-refactor `src/executor/httpExecutor.ts`) — the target URL comes
 * from a user-uploaded, untrusted OpenAPI spec, so every tool execution in
 * this deployed template must go through this check.
 *
 * Covers:
 *   - Private IPv4 ranges: 10.x, 172.16–31.x, 192.168.x, 127.x, 0.0.0.0/8
 *   - IPv6 loopback/link-local: ::1, fe80::
 *   - Cloud IMDS: 169.254.169.254 (AWS/GCP/Azure), fd00:ec2::254
 *   - Bare hostnames (no dot = no TLD, e.g. "localhost", "internal")
 *
 * Note: does not fully mitigate DNS rebinding (that requires post-resolve IP
 * checks). Blocking the known static addresses removes the obvious attack surface.
 */
export function validateOutboundUrl(rawUrl: string): void {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`SSRF guard: invalid URL "${rawUrl}"`);
  }

  const { hostname } = parsed;

  if (!hostname.includes(".") && !hostname.includes(":")) {
    throw new Error(`SSRF guard: bare hostname rejected — "${hostname}"`);
  }

  const h6 = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (h6 === "::1" || h6.startsWith("fe80:") || h6 === "fd00:ec2::254") {
    throw new Error(`SSRF guard: IPv6 private/loopback address rejected — "${hostname}"`);
  }

  const ipv4 = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [, a, b] = ipv4.map(Number);
    const blocked =
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168);

    if (blocked) {
      throw new Error(`SSRF guard: private/reserved IPv4 address rejected — "${hostname}"`);
    }
  }
}

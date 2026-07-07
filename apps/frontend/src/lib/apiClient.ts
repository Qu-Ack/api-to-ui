export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export interface DownloadedBlob {
  blob: Blob;
  filename: string;
}

export interface ApiClient {
  getJson<T = unknown>(path: string): Promise<T>;
  postJson<T = unknown>(path: string, body?: unknown): Promise<T>;
  postForBlob(path: string, defaultFilename?: string): Promise<DownloadedBlob>;
}

function extractFilename(contentDisposition: string | null, fallback: string): string {
  const match = contentDisposition?.match(/filename="?([^"]+)"?/);
  return match?.[1] ?? fallback;
}

async function readErrorMessage(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    return body.error ?? `Request failed with status ${res.status}`;
  } catch {
    return `Request failed with status ${res.status}`;
  }
}

/**
 * Thin fetch wrapper for talking to main-service: attaches the caller's
 * current Supabase access token as a bearer header (via a getter, so it
 * always reads the latest token rather than one captured at client
 * construction time) and normalizes error handling.
 */
export function createApiClient(
  baseUrl: string,
  getAccessToken: () => string | null,
  fetchImpl: typeof fetch = fetch
): ApiClient {
  function authHeaders(extra?: Record<string, string>): Record<string, string> {
    const token = getAccessToken();
    return {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...extra,
    };
  }

  async function getJson<T>(path: string): Promise<T> {
    const res = await fetchImpl(`${baseUrl}${path}`, { headers: authHeaders() });
    if (!res.ok) {
      throw new ApiError(await readErrorMessage(res), res.status);
    }
    return (await res.json()) as T;
  }

  async function postJson<T>(path: string, body?: unknown): Promise<T> {
    const res = await fetchImpl(`${baseUrl}${path}`, {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      throw new ApiError(await readErrorMessage(res), res.status);
    }
    return (await res.json()) as T;
  }

  async function postForBlob(path: string, defaultFilename = "download.zip"): Promise<DownloadedBlob> {
    const res = await fetchImpl(`${baseUrl}${path}`, { method: "POST", headers: authHeaders() });
    if (!res.ok) {
      throw new ApiError(await readErrorMessage(res), res.status);
    }
    return { blob: await res.blob(), filename: extractFilename(res.headers.get("content-disposition"), defaultFilename) };
  }

  return { getJson, postJson, postForBlob };
}

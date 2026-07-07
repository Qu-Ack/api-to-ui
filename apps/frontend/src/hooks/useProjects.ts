import { useCallback, useEffect, useState } from "react";
import type { ApiClient } from "../lib/apiClient.js";

export interface Project {
  id: string;
  name: string;
  status: "pending" | "ready" | "error";
  model: string;
  error_message?: string | null;
  created_at: string;
}

export interface UseProjectsResult {
  projects: Project[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

/** Loads and re-loads the caller's own projects from main-service. */
export function useProjects(api: ApiClient): UseProjectsResult {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getJson<Project[]>("/projects");
      setProjects(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { projects, loading, error, refresh };
}

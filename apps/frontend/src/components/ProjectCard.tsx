import { useState } from "react";
import type { Project } from "../hooks/useProjects.js";
import { Button } from "./ui/Button.js";
import { cn } from "../lib/utils.js";

export interface ProjectCardProps {
  project: Project;
  onGenerateAgentBackend: (projectId: string) => Promise<void>;
  onGenerateFrontend: (projectId: string) => Promise<void>;
}

const STATUS_STYLES: Record<Project["status"], string> = {
  ready: "bg-green-100 text-green-700",
  pending: "bg-amber-100 text-amber-700",
  error: "bg-red-100 text-red-700",
};

export function ProjectCard({ project, onGenerateAgentBackend, onGenerateFrontend }: ProjectCardProps) {
  const [generating, setGenerating] = useState<"agent-backend" | "frontend" | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  async function handleGenerate(kind: "agent-backend" | "frontend") {
    setGenerating(kind);
    setDownloadError(null);
    try {
      if (kind === "agent-backend") {
        await onGenerateAgentBackend(project.id);
      } else {
        await onGenerateFrontend(project.id);
      }
    } catch (err) {
      setDownloadError((err as Error).message);
    } finally {
      setGenerating(null);
    }
  }

  const notReady = project.status !== "ready";

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{project.name}</h3>
          <p className="text-xs text-slate-500">{project.model}</p>
        </div>
        <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium capitalize", STATUS_STYLES[project.status])}>
          {project.status}
        </span>
      </div>

      {project.status === "error" && project.error_message && (
        <p className="text-xs text-red-600">{project.error_message}</p>
      )}

      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={notReady || generating !== null}
          onClick={() => handleGenerate("agent-backend")}
        >
          {generating === "agent-backend" ? "Generating…" : "Download agent backend"}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={notReady || generating !== null}
          onClick={() => handleGenerate("frontend")}
        >
          {generating === "frontend" ? "Generating…" : "Download frontend"}
        </Button>
      </div>

      {downloadError && <p className="text-xs text-red-600">{downloadError}</p>}
    </div>
  );
}

import type { ApiClient } from "../lib/apiClient.js";
import { useProjects } from "../hooks/useProjects.js";
import { NewProjectForm, type NewProjectPayload } from "./NewProjectForm.js";
import { ProjectCard } from "./ProjectCard.js";
import { Button } from "./ui/Button.js";

export interface ProjectsPageProps {
  api: ApiClient;
  onSignOut: () => void;
  downloadBlob: (blob: Blob, filename: string) => void;
}

export function ProjectsPage({ api, onSignOut, downloadBlob }: ProjectsPageProps) {
  const { projects, loading, error, refresh } = useProjects(api);

  async function handleCreateProject(payload: NewProjectPayload) {
    await api.postJson("/projects", payload);
    await refresh();
  }

  async function handleGenerate(kind: "agent-backend" | "frontend", projectId: string) {
    const { blob, filename } = await api.postForBlob(`/projects/${projectId}/generate/${kind}`);
    downloadBlob(blob, filename);
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
        <h1 className="text-lg font-semibold text-slate-900">API to UI</h1>
        <Button variant="ghost" size="sm" onClick={onSignOut}>
          Sign out
        </Button>
      </header>

      <main className="mx-auto max-w-3xl space-y-6 px-6 py-8">
        <NewProjectForm onSubmit={handleCreateProject} />

        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Your projects</h2>
          {loading && <p className="text-sm text-slate-500">Loading…</p>}
          {error && <p className="text-sm text-red-600">{error}</p>}
          {!loading && projects.length === 0 && (
            <p className="text-sm text-slate-500">No projects yet — create one above to get started.</p>
          )}
          {projects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              onGenerateAgentBackend={(id) => handleGenerate("agent-backend", id)}
              onGenerateFrontend={(id) => handleGenerate("frontend", id)}
            />
          ))}
        </div>
      </main>
    </div>
  );
}

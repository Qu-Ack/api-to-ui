import { useId, useState, type FormEvent } from "react";
import { Button } from "./ui/Button.js";

export interface NewProjectPayload {
  name: string;
  specSource: { type: "url"; url: string };
  model: { provider: "openai"; modelId: string };
}

export interface NewProjectFormProps {
  onSubmit: (payload: NewProjectPayload) => Promise<void>;
}

const MODEL_OPTIONS = ["gpt-4o", "gpt-4o-mini"];

export function NewProjectForm({ onSubmit }: NewProjectFormProps) {
  const nameId = useId();
  const specUrlId = useId();
  const modelId = useId();

  const [name, setName] = useState("");
  const [specUrl, setSpecUrl] = useState("");
  const [model, setModel] = useState(MODEL_OPTIONS[0]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = name.trim().length > 0 && specUrl.trim().length > 0 && !submitting;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        name: name.trim(),
        specSource: { type: "url", url: specUrl.trim() },
        model: { provider: "openai", modelId: model },
      });
      setName("");
      setSpecUrl("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-sm font-semibold text-slate-900">New project</h2>

      <div className="space-y-1">
        <label htmlFor={nameId} className="text-xs font-medium text-slate-600">
          Project name
        </label>
        <input
          id={nameId}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="My Todo API"
          className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
        />
      </div>

      <div className="space-y-1">
        <label htmlFor={specUrlId} className="text-xs font-medium text-slate-600">
          OpenAPI spec URL
        </label>
        <input
          id={specUrlId}
          value={specUrl}
          onChange={(e) => setSpecUrl(e.target.value)}
          placeholder="https://example.com/openapi.yaml"
          className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
        />
      </div>

      <div className="space-y-1">
        <label htmlFor={modelId} className="text-xs font-medium text-slate-600">
          Model
        </label>
        <select
          id={modelId}
          value={model}
          onChange={(e) => setModel(e.target.value)}
          className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
        >
          {MODEL_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </div>

      <Button type="submit" disabled={!canSubmit} className="w-full">
        {submitting ? "Creating…" : "Create project"}
      </Button>

      {error && <p className="text-sm text-red-600">{error}</p>}
    </form>
  );
}

import { Button } from "./ui/Button.js";

export interface LoginPageProps {
  onSignIn: () => void;
  error?: string | null;
}

export function LoginPage({ onSignIn, error }: LoginPageProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-xl font-semibold text-slate-900">API to UI</h1>
        <p className="mt-2 text-sm text-slate-500">
          Turn an OpenAPI spec into a deployable chat agent and frontend.
        </p>
        <Button className="mt-6 w-full" onClick={onSignIn}>
          Continue with Google
        </Button>
        {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
      </div>
    </div>
  );
}

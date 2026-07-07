import { useMemo } from "react";
import { LoginPage } from "./components/LoginPage.js";
import { ProjectsPage } from "./components/ProjectsPage.js";
import { createApiClient } from "./lib/apiClient.js";
import { triggerBlobDownload } from "./lib/download.js";
import { getSupabaseClient, signInWithGoogle, signOut } from "./lib/supabaseClient.js";
import { useSession } from "./hooks/useSession.js";

const MAIN_SERVICE_URL = import.meta.env.VITE_MAIN_SERVICE_URL;

export default function App() {
  if (!import.meta.env.VITE_SUPABASE_URL || !import.meta.env.VITE_SUPABASE_ANON_KEY || !MAIN_SERVICE_URL) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-center">
        <p className="max-w-md text-sm text-slate-600">
          Missing configuration. Set <code>VITE_SUPABASE_URL</code>, <code>VITE_SUPABASE_ANON_KEY</code>, and{" "}
          <code>VITE_MAIN_SERVICE_URL</code> (see <code>.env.example</code>) before running this app.
        </p>
      </div>
    );
  }

  const supabase = getSupabaseClient();
  const { session, loading } = useSession(supabase);

  const api = useMemo(
    () => createApiClient(MAIN_SERVICE_URL, () => session?.access_token ?? null),
    [session?.access_token]
  );

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">Loading…</div>;
  }

  if (!session) {
    return <LoginPage onSignIn={() => void signInWithGoogle()} />;
  }

  return <ProjectsPage api={api} onSignOut={() => void signOut()} downloadBlob={triggerBlobDownload} />;
}

import { useEffect, useState } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";

export interface UseSessionResult {
  session: Session | null;
  loading: boolean;
}

/** Tracks the current Supabase auth session, live-updating across sign-in/out. */
export function useSession(supabase: SupabaseClient): UseSessionResult {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      setSession(data.session);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [supabase]);

  return { session, loading };
}

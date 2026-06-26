import { createContext, useCallback, useContext, useState } from "react";

interface StaleDataContextValue {
  staleResources: Set<string>;
  notifyMutation: (resources: string[]) => void;
  clearStale: (resources: string[]) => void;
}

const StaleDataContext = createContext<StaleDataContextValue | null>(null);

export function StaleDataProvider({ children }: { children: React.ReactNode }) {
  const [staleResources, setStaleResources] = useState<Set<string>>(new Set());

  const notifyMutation = useCallback((resources: string[]) => {
    if (resources.length === 0) return;
    setStaleResources((prev) => {
      const next = new Set(prev);
      resources.forEach((r) => next.add(r));
      return next;
    });
  }, []);

  const clearStale = useCallback((resources: string[]) => {
    if (resources.length === 0) return;
    setStaleResources((prev) => {
      const next = new Set(prev);
      resources.forEach((r) => next.delete(r));
      return next;
    });
  }, []);

  return (
    <StaleDataContext.Provider value={{ staleResources, notifyMutation, clearStale }}>
      {children}
    </StaleDataContext.Provider>
  );
}

export function useStaleData(): StaleDataContextValue {
  const ctx = useContext(StaleDataContext);
  if (!ctx) throw new Error("useStaleData must be used inside StaleDataProvider");
  return ctx;
}

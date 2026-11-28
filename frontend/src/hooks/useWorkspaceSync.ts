import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "../api";
import type { WorkspaceState } from "../api";
// Receive the current account data and its last server revision.
// Only one request runs at a time; changes made during a request follow it.
export function useWorkspaceSync(
  state: WorkspaceState,
  initialRevision: number,
) {
  const current = JSON.stringify(state);
  const latest = useRef({ state, current });
  latest.current = { state, current };
  const saved = useRef(current);
  const revision = useRef(initialRevision);
  const flight = useRef<Promise<boolean> | null>(null);
  const blocked = useRef(false);
  const mounted = useRef(true);
  const [status, setStatus] = useState<"saved" | "saving" | "error">("saved");
  const [error, setError] = useState("");
  const [requiresReload, setRequiresReload] = useState(false);
  const flush = useCallback(async (): Promise<boolean> => {
    if (blocked.current) return false;
    if (flight.current) {
      const ok = await flight.current;
      if (!ok) return false;
      if (saved.current === latest.current.current) return true;
    }
    const run = async () => {
      while (saved.current !== latest.current.current) {
        const snapshot = latest.current;
        if (mounted.current) setStatus("saving");
        try {
          const response = await api<{
            revision: number;
            settings?: WorkspaceState["settings"];
          }>("workspace/", "PUT", {
            ...snapshot.state,
            revision: revision.current,
          });
          revision.current = response.revision;
          if (
            snapshot.state.settings.featuredRecipeId !== undefined &&
            response.settings?.featuredRecipeId !==
              snapshot.state.settings.featuredRecipeId
          ) {
            throw new Error(
              "The server has not saved your featured recipe. Restart the dev server, then retry saving.",
            );
          }
          saved.current = snapshot.current;
        } catch (err) {
          // Replaying a stale revision or expired session cannot resolve the error.
          // Keep unsaved data in memory so the user can export it before reloading.
          if (err instanceof ApiError && [403, 409].includes(err.status)) {
            blocked.current = true;
            if (mounted.current) setRequiresReload(true);
          }
          if (mounted.current) {
            setError((err as Error).message);
            setStatus("error");
          }
          return false;
        }
      }
      if (mounted.current) {
        setError("");
        setStatus("saved");
      }
      return true;
    };
    flight.current = run();
    try {
      return await flight.current;
    } finally {
      flight.current = null;
    }
  }, []);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (current === saved.current) return;
    setStatus((s) => (s === "error" ? s : "saving"));
    // 700 ms is an assigned debounce delay. It is not a measured user result.
    const featuredChanged =
      state.settings.featuredRecipeId !==
      (JSON.parse(saved.current) as WorkspaceState).settings.featuredRecipeId;
    const timer = setTimeout(() => void flush(), featuredChanged ? 0 : 700);
    return () => clearTimeout(timer);
  }, [current, flush]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (saved.current !== latest.current.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  return {
    status,
    error,
    flush,
    requiresReload,
    hasUnsaved: () => saved.current !== latest.current.current,
  };
}

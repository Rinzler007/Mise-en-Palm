import { useEffect, useState } from "react";
import { api, ApiError } from "../api";
import type { User, Workspace } from "../api";
import { initialRecipes } from "../data";
import App from "../App";
import PublicHome from "./PublicHome";
export default function AuthGate() {
  const [screen, setScreen] = useState<"home" | "account">("home");
  const [user, setUser] = useState<User | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<"login" | "register">("login");
  const [busy, setBusy] = useState(false);
  async function load() {
    setLoading(true);
    setError("");
    try {
      const session = await api<{ user: User | null }>("auth/session/");
      setUser(session.user);
      if (session.user) await loadWorkspace();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }
  async function loadWorkspace() {
    let state = await api<Workspace>("workspace/");
    if (!state.initialized) {
      const initialized = { ...state, recipes: initialRecipes };
      try {
        const result = await api<{ revision: number }>(
          "workspace/",
          "PUT",
          initialized,
        );
        state = {
          ...initialized,
          revision: result.revision,
          initialized: true,
        };
      } catch (error) {
        if (error instanceof ApiError && error.status === 409)
          state = await api<Workspace>("workspace/");
        else throw error;
      }
    }
    setWorkspace(state);
  }
  useEffect(() => {
    void load();
  }, []);
  if (loading || (user && !workspace && busy))
    return <main className="auth-loading">Loading your account…</main>;
  const publicParams = new URLSearchParams(window.location.search);
  const publicView =
    ["home", "recipes", "about", "people", "profile"].includes(
      publicParams.get("view") ?? "",
    ) || publicParams.has("shared");
  if (user && workspace && publicView)
    return (
      <PublicHome
        signedIn
        recipes={workspace.recipes}
        onAccount={() => {}}
        onAdd={async (recipe) => {
          const next = {
            ...workspace,
            recipes: [recipe, ...workspace.recipes],
          };
          const saved = await api<{ revision: number }>(
            "workspace/",
            "PUT",
            next,
          );
          setWorkspace({ ...next, revision: saved.revision });
        }}
      />
    );
  if (user && workspace)
    return (
      <App
        key={user.id}
        initialWorkspace={workspace}
        user={user}
        onLogout={async () => {
          await api("auth/logout/", "POST");
          setWorkspace(null);
          setUser(null);
          setScreen("home");
        }}
      />
    );
  if (!user && screen === "home")
    return (
      <PublicHome
        onAccount={(next) => {
          setMode(next);
          setScreen("account");
        }}
      />
    );
  return (
    <main className="auth-page">
      <section className="auth-intro">
        <a href="/" className="auth-wordmark">
          mise en palm
        </a>
        <div>
          <h1>
            Your recipes.
            <br />
            Ready when you are.
          </h1>
          <p>
            Save recipes, plan your week and cook with gesture and voice
            controls.
          </p>
        </div>
        <img src="/assets/pasta.jpg" alt="Fresh pasta with vegetables" />
      </section>
      <section className="auth-form-panel">
        <a className="back-link auth-back-link" href="/?view=home">
          <span aria-hidden="true">←</span> Back to recipes
        </a>
        <div className="auth-form-wrap">
          {user ? (
            <>
              <h1>Couldn’t load your recipes</h1>
              <p className="error" role="alert">
                {error}
              </p>
              <button className="btn primary" onClick={() => void load()}>
                Try again
              </button>
            </>
          ) : (
            <>
              <h1>{mode === "login" ? "Sign in" : "Create an account"}</h1>
              <p>
                {mode === "login"
                  ? "Access your saved recipes and meal plans."
                  : "Keep your recipes and cooking notes in your own account."}
              </p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const data = new FormData(form);
                  setBusy(true);
                  setError("");
                  try {
                    await api("auth/session/");
                    const response = await api<{ user: User }>(
                      `auth/${mode}/`,
                      "POST",
                      {
                        username: data.get("username"),
                        password: data.get("password"),
                      },
                    );
                    setUser(response.user);
                    await loadWorkspace();
                    form.reset();
                  } catch (err) {
                    setError((err as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <label>
                  Username
                  <input
                    name="username"
                    autoComplete="username"
                    required
                    maxLength={150}
                    autoCapitalize="none"
                    spellCheck={false}
                  />
                </label>
                <label>
                  Password
                  <input
                    name="password"
                    type="password"
                    autoComplete={
                      mode === "login" ? "current-password" : "new-password"
                    }
                    required
                    minLength={mode === "register" ? 10 : 1}
                    maxLength={256}
                  />
                </label>
                {mode === "register" && (
                  <p className="auth-help">
                    Use at least 10 characters. Avoid common passwords and your
                    username.
                  </p>
                )}
                {error && (
                  <p className="error" role="alert">
                    {error}
                  </p>
                )}
                <button className="btn primary" disabled={busy} type="submit">
                  {busy
                    ? "Please wait…"
                    : mode === "login"
                      ? "Sign in"
                      : "Create account"}
                </button>
              </form>
              <p className="auth-switch">
                {mode === "login"
                  ? "New to Mise en Palm?"
                  : "Already have an account?"}{" "}
                <button
                  disabled={busy}
                  onClick={() => {
                    setMode((m) => (m === "login" ? "register" : "login"));
                    setError("");
                  }}
                >
                  {mode === "login" ? "Create an account" : "Sign in"}
                </button>
              </p>
            </>
          )}
        </div>
      </section>
    </main>
  );
}

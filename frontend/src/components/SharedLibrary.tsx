import type { ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import type { Recipe } from "../types";
import RecipeDiscussion, { type SharedRecipeInfo } from "./RecipeDiscussion";
import RecipePhotos from "./RecipePhotos";
import Modal from "./Modal";
import { ingredientQuantity } from "../lib";

type Shared = SharedRecipeInfo & { recipe: Recipe };
type Result = { recipes: Shared[]; page: number; pages: number; total: number };
function LibraryFrame({
  inline,
  page,
  title,
  onClose,
  children,
}: {
  inline: boolean;
  page: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  if (inline && !page)
    return (
      <section className="public-library">
        <h2>{title}</h2>
        {children}
      </section>
    );
  return (
    <Modal title={title} onClose={onClose} wide page={page}>
      {children}
    </Modal>
  );
}
export default function SharedLibrary({
  recipes,
  initialSource = "",
  guest = false,
  inline = false,
  onSignIn = () => {},
  onClose,
  onAdd,
}: {
  recipes: Recipe[];
  initialSource?: string;
  guest?: boolean;
  inline?: boolean;
  onSignIn?: () => void;
  onClose: () => void;
  onAdd: (recipe: Recipe) => void | Promise<void>;
}) {
  const [result, setResult] = useState<Result | null>(null);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState(
    () => new URLSearchParams(window.location.search).get("q") ?? "",
  );
  const [search, setSearch] = useState(
    () => new URLSearchParams(window.location.search).get("q") ?? "",
  );
  const [selected, setSelected] = useState<Shared | null>(null);
  const [source, setSource] = useState(initialSource);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [added, setAdded] = useState<string[]>([]);
  const [feed, setFeed] = useState<"all" | "following">("all");
  const [authorFilter, setAuthorFilter] = useState<number | null>(() => {
    const id = Number(
      new URLSearchParams(window.location.search).get("author"),
    );
    return Number.isInteger(id) && id > 0 ? id : null;
  });
  const generation = useRef(0);
  const load = useCallback(async () => {
    const ticket = ++generation.current;
    setLoading(true);
    setError("");
    try {
      const data = await api<Result>(
        `shared-recipes/?page=${page}&q=${encodeURIComponent(search)}&following=${feed === "following" ? "1" : "0"}${authorFilter ? `&author=${authorFilter}` : ""}`,
      );
      if (ticket === generation.current) setResult(data);
    } catch (e) {
      if (ticket === generation.current) setError((e as Error).message);
    } finally {
      if (ticket === generation.current) setLoading(false);
    }
  }, [page, search, feed, authorFilter]);
  useEffect(() => {
    void load();
    return () => {
      generation.current++;
    };
  }, [load]);
  useEffect(() => {
    const sharedId = new URLSearchParams(window.location.search).get("shared");
    if (!sharedId || !/^[0-9a-f-]{36}$/i.test(sharedId)) return;
    let live = true;
    api<Shared>(`shared-recipes/${sharedId}/`)
      .then((item) => {
        if (live) setSelected(item);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, []);
  function updateSelected(patch: Partial<SharedRecipeInfo>) {
    setSelected((current) => (current ? { ...current, ...patch } : current));
    setResult((current) =>
      current
        ? {
            ...current,
            recipes: current.recipes.map((r) =>
              r.id === selected?.id ? { ...r, ...patch } : r,
            ),
          }
        : current,
    );
  }
  function signIn() {
    if (selected) {
      const url = new URL(window.location.href);
      url.searchParams.set("shared", selected.id);
      window.history.replaceState(null, "", url);
    }
    onSignIn();
  }
  async function publish() {
    const recipe = recipes.find((r) => r.id === source);
    if (!recipe || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const published = await api<Shared>("shared-recipes/", "POST", recipe);
      setSelected(published);
      setMessage(
        "Your recipe is shared. Sharing it again updates the public copy.",
      );
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function remove(item: Shared) {
    if (
      !window.confirm(
        `Stop sharing “${item.recipe.title}”? Your private recipe and copies already saved by others will remain.`,
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      await api(`shared-recipes/${item.id}/`, "DELETE");
      setSelected(null);
      setMessage("The recipe is no longer shared.");
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function add(item: Shared) {
    if (recipes.length >= 500) {
      setError("Your library has reached its 500-recipe limit.");
      return;
    }
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await onAdd({ ...item.recipe, id: crypto.randomUUID(), favorite: false });
      setAdded((ids) => [...ids, item.id]);
      setMessage(
        "A copy was added to My recipes. You can edit and cook it there.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <LibraryFrame
      inline={inline}
      title={
        selected ? selected.recipe.title : guest ? "Recipes" : "Shared recipes"
      }
      onClose={() => {
        if (selected) {
          setSelected(null);
        } else onClose();
      }}
      page={Boolean(selected)}
    >
      <div className="shared-library">
        {!selected && (
          <>
            <p>
              Discover recipes shared by other cooks and save a copy to your own
              kitchen.
            </p>
            {!guest && !inline && (
              <details className="shared-publish" open={Boolean(initialSource)}>
                <summary>
                  {initialSource
                    ? `Share ${recipes.find((r) => r.id === initialSource)?.title ?? "this recipe"}`
                    : "Share one of my recipes"}
                </summary>
                <p>
                  Sharing publishes the recipe, its photos and your username for
                  anyone to view. Your recipes stay private until you share
                  them. Private notes, meal plans and research records stay in
                  your account.
                </p>
                {initialSource ? (
                  <p className="share-target">
                    <strong>
                      {recipes.find((r) => r.id === initialSource)?.title}
                    </strong>
                  </p>
                ) : (
                  <>
                    <label htmlFor="share-recipe">Choose a recipe</label>
                    <select
                      id="share-recipe"
                      value={source}
                      onChange={(e) => setSource(e.target.value)}
                      disabled={busy}
                    >
                      <option value="">Select a recipe</option>
                      {recipes.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.title}
                        </option>
                      ))}
                    </select>
                  </>
                )}
                <button
                  className="btn primary"
                  disabled={!source || busy}
                  onClick={() => void publish()}
                >
                  {busy ? "Saving…" : "Share publicly"}
                </button>
                <small>
                  Only share recipes and photos you have permission to publish.
                  Private edits do not change the public copy until you share it
                  again.
                </small>
              </details>
            )}
            {guest && (
              <p>
                You can browse without an account.{" "}
                <button className="author-link" onClick={signIn}>
                  Sign in or create an account
                </button>{" "}
                to save recipes, follow cooks, like or comment.
              </p>
            )}
            <div className="shared-feed-controls">
              <button
                className="btn secondary"
                aria-pressed={feed === "all" && !authorFilter}
                onClick={() => {
                  setFeed("all");
                  setAuthorFilter(null);
                  setSelected(null);
                  setPage(1);
                }}
              >
                All recipes
              </button>
              <button
                className="btn secondary"
                aria-pressed={feed === "following"}
                onClick={() => {
                  if (guest) {
                    signIn();
                    return;
                  }
                  setFeed("following");
                  setAuthorFilter(null);
                  setSelected(null);
                  setPage(1);
                }}
              >
                Following
              </button>
            </div>
            <form
              className="shared-search"
              onSubmit={(e) => {
                e.preventDefault();
                setPage(1);
                setSearch(query);
                setSelected(null);
              }}
            >
              <label htmlFor="shared-search">Find a shared recipe</label>
              <input
                id="shared-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by recipe title"
              />
              <button className="btn secondary" type="submit">
                Search
              </button>
            </form>
          </>
        )}
        <p role="status" aria-live="polite">
          {message}
        </p>
        {error && (
          <p role="alert" className="shared-error">
            {error}{" "}
            <button className="btn secondary" onClick={() => void load()}>
              Try again
            </button>
          </p>
        )}
        {loading ? (
          <p role="status">Loading shared recipes…</p>
        ) : selected ? (
          <section className="shared-detail">
            <div className="recipe-overview-hero">
              <RecipePhotos key={selected.id} recipe={selected.recipe} />
              <div className="detail-intro">
                <p className="recipe-category">{selected.recipe.category}</p>
                <h1>{selected.recipe.title}</h1>
                <p>
                  Shared by{" "}
                  <button
                    className="author-link"
                    onClick={() => {
                      window.location.href = `/?view=profile&cook=${selected.authorId}`;
                    }}
                  >
                    {selected.author}
                  </button>
                </p>
                <p>{selected.recipe.description}</p>
                <a className="discussion-jump" href="#shared-recipe-discussion">
                  See likes and comments ({selected.commentCount})
                </a>
                <p>
                  {selected.recipe.servings} servings ·{" "}
                  {selected.recipe.minutes} minutes
                </p>
                <div className="button-row shared-detail-actions">
                  <button
                    className="btn primary"
                    disabled={busy || added.includes(selected.id)}
                    onClick={() => (guest ? signIn() : add(selected))}
                  >
                    {added.includes(selected.id)
                      ? "Added to My recipes"
                      : "Save a copy to My recipes"}
                  </button>
                  {selected.isOwner && (
                    <button
                      className="btn secondary"
                      disabled={busy}
                      onClick={() => void remove(selected)}
                    >
                      Stop sharing
                    </button>
                  )}
                </div>
              </div>
            </div>
            <div className="detail-columns">
              <section>
                <h4>Ingredients</h4>
                <ul>
                  {selected.recipe.ingredients.map((i, n) => (
                    <li key={n}>
                      {ingredientQuantity(i)} {i.name}
                    </li>
                  ))}
                </ul>
              </section>
              <section>
                <h4>Instructions</h4>
                <ol>
                  {selected.recipe.steps.map((step, n) => (
                    <li key={n}>
                      {step.section && (
                        <span className="recipe-section-label">
                          {step.section}
                        </span>
                      )}
                      {step.text}
                      {step.minutes ? ` (${step.minutes} min)` : ""}
                    </li>
                  ))}
                </ol>
              </section>
            </div>
            <div id="shared-recipe-discussion">
              <RecipeDiscussion
                key={selected.id}
                item={selected}
                guest={guest}
                onSignIn={signIn}
                onChange={updateSelected}
                onAuthor={(id) => {
                  window.location.href = `/?view=profile&cook=${id}`;
                }}
              />
            </div>
          </section>
        ) : (
          <>
            {result?.recipes.length === 0 && (
              <p>
                No shared recipes yet{search ? " match your search" : ""}. You
                can share a recipe from your own library.
              </p>
            )}
            <div className="shared-grid">
              {result?.recipes.map((item) => (
                <article key={item.id} className="shared-recipe">
                  {item.recipe.image && (
                    <img
                      src={item.recipe.image}
                      alt=""
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <div>
                    <h3>{item.recipe.title}</h3>
                    <p className="shared-author">
                      Shared by{" "}
                      <button
                        className="author-link"
                        onClick={() => {
                          window.location.href = `/?view=profile&cook=${item.authorId}`;
                        }}
                      >
                        {item.author}
                      </button>
                    </p>
                    <p>
                      {item.likes} likes · {item.commentCount} comments
                    </p>
                    <p>
                      {item.recipe.minutes} minutes · {item.recipe.servings}{" "}
                      servings
                    </p>
                    <div className="shared-card-actions button-row">
                      <button
                        className="btn secondary"
                        onClick={() => setSelected(item)}
                      >
                        View recipe
                      </button>
                      {item.isOwner && (
                        <button
                          className="btn secondary"
                          disabled={busy}
                          onClick={() => void remove(item)}
                        >
                          Stop sharing
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
            {result && result.pages > 1 && (
              <div className="shared-pagination">
                <button
                  className="btn secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </button>
                <span>
                  Page {page} of {result.pages}
                </span>
                <button
                  className="btn secondary"
                  disabled={page >= result.pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </LibraryFrame>
  );
}

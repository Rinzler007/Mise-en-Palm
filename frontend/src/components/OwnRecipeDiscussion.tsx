import { useEffect, useState } from "react";
import { api } from "../api";
import RecipeDiscussion, { type SharedRecipeInfo } from "./RecipeDiscussion";
export default function OwnRecipeDiscussion({
  recipeId,
  onShare,
}: {
  recipeId: string;
  onShare: () => void;
}) {
  const [item, setItem] = useState<SharedRecipeInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    setLoading(true);
    setError("");
    api<{ publication: SharedRecipeInfo | null }>(
      `my-publication/?source=${encodeURIComponent(recipeId)}`,
    )
      .then((data) => {
        if (live) setItem(data.publication);
      })
      .catch((e) => {
        if (live) setError(e.message);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [recipeId]);
  return (
    <section id="recipe-discussion" className="own-recipe-discussion">
      <h2>Likes and comments</h2>
      {loading ? (
        <p role="status">Loading discussion…</p>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : item ? (
        <>
          <p>
            Discussion belongs to your shared copy. Your private recipe changes
            appear there after you share an update.
          </p>
          <RecipeDiscussion
            item={item}
            onChange={(patch) =>
              setItem((current) =>
                current ? { ...current, ...patch } : current,
              )
            }
            onAuthor={(id) => {
              window.location.href = `/?view=profile&cook=${id}`;
            }}
          />
        </>
      ) : (
        <>
          <p>
            This recipe is private. Share it publicly to let people like it and
            join the conversation.
          </p>
          <button className="btn primary" onClick={onShare}>
            Share this recipe
          </button>
        </>
      )}
    </section>
  );
}

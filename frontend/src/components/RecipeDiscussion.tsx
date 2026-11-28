import { useEffect, useState } from "react";
import { api } from "../api";
export type SharedRecipeInfo = {
  id: string;
  author: string;
  authorId: number;
  isOwner: boolean;
  likes: number;
  liked: boolean;
  commentCount: number;
};
type Comment = {
  id: number;
  author: string;
  authorId: number;
  text: string;
  createdAt: string;
  canDelete: boolean;
};
type Comments = { comments: Comment[]; total: number; page: number };
export default function RecipeDiscussion({
  item,
  guest = false,
  onSignIn = () => {},
  onChange,
  onAuthor,
}: {
  item: SharedRecipeInfo;
  guest?: boolean;
  onSignIn?: () => void;
  onChange: (patch: Partial<SharedRecipeInfo>) => void;
  onAuthor: (id: number) => void;
}) {
  const [comments, setComments] = useState<Comments | null>(null);
  const [page, setPage] = useState(1);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    let live = true;
    setError("");
    setComments(null);
    api<Comments>(`shared-recipes/${item.id}/comments/?page=${page}`)
      .then((data) => {
        if (live) setComments(data);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [item.id, page]);
  async function like() {
    setBusy(true);
    setError("");
    try {
      onChange(
        await api<{ likes: number; liked: boolean }>(
          `shared-recipes/${item.id}/like/`,
          "PUT",
          { liked: !item.liked },
        ),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function post(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      await api(`shared-recipes/${item.id}/comments/`, "POST", { text });
      setText("");
      const data = await api<Comments>(`shared-recipes/${item.id}/comments/`);
      setPage(1);
      setComments(data);
      onChange({ commentCount: data.total });
      setMessage("Your comment was posted.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function remove(id: number) {
    if (!window.confirm("Delete this comment?")) return;
    setBusy(true);
    setError("");
    try {
      await api(`comments/${id}/`, "DELETE");
      const data = await api<Comments>(
        `shared-recipes/${item.id}/comments/?page=${page}`,
      );
      if (!data.comments.length && page > 1) setPage((p) => p - 1);
      else setComments(data);
      onChange({ commentCount: data.total });
      setMessage("The comment was deleted.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function share() {
    const url = new URL(window.location.href);
    url.search = "";
    url.hash = "";
    url.searchParams.set("shared", item.id);
    setLink(url.toString());
    setMessage("");
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(url.toString());
        setMessage(
          "Recipe link copied. Local links only work where this app is running.",
        );
      } else
        setMessage(
          "Copy the recipe link below. Local links only work where this app is running.",
        );
    } catch {
      setMessage("Select and copy the recipe link below.");
    }
  }
  return (
    <section className="recipe-discussion">
      <div className="recipe-social-actions">
        <button
          className="btn secondary"
          disabled={busy}
          aria-pressed={item.liked}
          onClick={() => (guest ? onSignIn() : void like())}
        >
          {item.liked ? "Unlike" : "Like"} ({item.likes})
        </button>
        <button className="btn secondary" onClick={() => void share()}>
          Copy recipe link
        </button>
      </div>
      {link && (
        <label>
          Recipe link
          <input value={link} readOnly onFocus={(e) => e.target.select()} />
        </label>
      )}
      <p role="status" aria-live="polite">
        {message}
      </p>
      {error && (
        <p role="alert" className="shared-error">
          {error}
        </p>
      )}
      <h4>Comments ({comments?.total ?? item.commentCount})</h4>
      {guest ? (
        <button className="btn secondary" onClick={onSignIn}>
          Sign in or create an account to comment
        </button>
      ) : (
        <form onSubmit={(e) => void post(e)}>
          <label htmlFor="recipe-comment">
            Add a comment
            <textarea
              id="recipe-comment"
              value={text}
              maxLength={1500}
              rows={3}
              required
              placeholder="Share a cooking tip or ask about this recipe."
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <button
            className="btn primary"
            type="submit"
            disabled={busy || !text.trim()}
          >
            {busy ? "Saving…" : "Post comment"}
          </button>
          <small>
            Comments are public. Your username is shown unless you have a public
            display name.
          </small>
        </form>
      )}
      {!comments && !error && <p role="status">Loading comments…</p>}
      {comments?.total === 0 && <p>No comments yet.</p>}
      <ul className="recipe-comments">
        {comments?.comments.map((comment) => (
          <li key={comment.id}>
            <button
              className="author-link"
              onClick={() => onAuthor(comment.authorId)}
            >
              {comment.author}
            </button>
            <time dateTime={comment.createdAt}>
              {new Date(comment.createdAt).toLocaleDateString()}
            </time>
            <p>{comment.text}</p>
            {comment.canDelete && (
              <button
                className="btn secondary"
                disabled={busy}
                onClick={() => void remove(comment.id)}
              >
                Delete comment
              </button>
            )}
          </li>
        ))}
      </ul>
      {comments && comments.total > 20 && (
        <div className="shared-pagination">
          <button
            className="btn secondary"
            disabled={page <= 1 || busy}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous comments
          </button>
          <span>Page {page}</span>
          <button
            className="btn secondary"
            disabled={page * 20 >= comments.total || busy}
            onClick={() => setPage((p) => p + 1)}
          >
            Next comments
          </button>
        </div>
      )}
    </section>
  );
}

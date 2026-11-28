import { useEffect, useState, useId, useRef } from "react";
import { api } from "../api";
import PhotoEditor from "./PhotoEditor";
import type { Recipe } from "../types";

export type ProfileData = {
  id: number;
  username: string;
  isOwner: boolean;
  is_public: boolean;
  display_name?: string;
  bio?: string;
  avatar?: string;
  instagram?: string;
  website?: string;
  followers?: number;
  following?: number;
  isFollowing?: boolean;
  featuredPublicationId?: string | null;
  followingCooks?: {
    id: number;
    username: string;
    display_name: string;
    avatar: string;
  }[];
};
function ProfileIdentity({ profile }: { profile: ProfileData }) {
  return (
    <div className="profile-identity">
      {profile.avatar ? (
        <img
          className="profile-photo"
          src={profile.avatar}
          alt={`${profile.display_name || profile.username}'s profile`}
        />
      ) : (
        <span className="profile-initial" aria-hidden="true">
          {(profile.display_name || profile.username).charAt(0).toUpperCase()}
        </span>
      )}
      <div>
        <h3>{profile.display_name || profile.username}</h3>
        <p>@{profile.username}</p>
      </div>
    </div>
  );
}
function FollowingKitchens({ profile }: { profile: ProfileData }) {
  return (
    <section className="following-kitchens">
      <h3>Following</h3>
      {profile.followingCooks === undefined ? (
        <p role="alert">
          The following list could not be loaded. Restart the dev server, then
          refresh this page.
        </p>
      ) : profile.followingCooks.length ? (
        <div className="following-cooks">
          {profile.followingCooks.map((cook) => (
            <a key={cook.id} href={`/?view=profile&cook=${cook.id}`}>
              {cook.avatar && <img src={cook.avatar} alt="" />}
              <span>
                {cook.display_name || cook.username}
                <small>@{cook.username}</small>
              </span>
            </a>
          ))}
          {(profile.following ?? 0) > profile.followingCooks.length && (
            <p>
              Showing {profile.followingCooks.length} of {profile.following}{" "}
              public cooks.
            </p>
          )}
        </div>
      ) : (
        <p>
          {profile.isOwner
            ? "You are not following any public cooks yet."
            : "No public cooks followed yet."}{" "}
          <a href="/?search=cooks">Find cooks</a>
        </p>
      )}
    </section>
  );
}
function PublicKitchen({ profile }: { profile: ProfileData }) {
  const [result, setResult] = useState<{
    recipes: { id: string; recipe: Recipe }[];
    pages: number;
    total: number;
  } | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    setResult(null);
    setError("");
    api<{
      recipes: { id: string; recipe: Recipe }[];
      pages: number;
      total: number;
    }>(`shared-recipes/?author=${profile.id}&page=${page}`)
      .then((data) => {
        if (live) setResult(data);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [profile.id, page]);
  return (
    <section className="public-kitchen">
      <div className="profile-recipes-heading">
        <h2>Shared recipes{result ? ` (${result.total})` : ""}</h2>
        {profile.featuredPublicationId && (
          <a href={`/?shared=${profile.featuredPublicationId}`}>
            Featured recipe <span aria-hidden="true">→</span>
          </a>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {!result && !error && <p role="status">Loading recipes...</p>}
      {result && !result.recipes.length && (
        <div className="profile-empty-state">
          <h3>
            {profile.isOwner
              ? "Your shared recipes will appear here"
              : "No shared recipes yet"}
          </h3>
          <p>
            {profile.isOwner
              ? "Share a recipe from your kitchen to add it to your profile."
              : "Check back when this cook shares a recipe."}
          </p>
          {profile.isOwner && (
            <a className="btn primary" href="/?view=kitchen">
              Go to my kitchen
            </a>
          )}
        </div>
      )}
      <div className="kitchen-recipe-grid">
        {result?.recipes.map((item) => (
          <a href={`/?shared=${item.id}`} key={item.id}>
            <img src={item.recipe.image} alt="" loading="lazy" />
            <div>
              <h3>{item.recipe.title}</h3>
              <p>
                {item.recipe.minutes} min · {item.recipe.servings} servings
              </p>
              {profile.featuredPublicationId === item.id && (
                <strong>Featured recipe</strong>
              )}
            </div>
          </a>
        ))}
      </div>
      {result && result.pages > 1 && (
        <div className="button-row">
          <button
            className="btn secondary"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          <span>
            Page {page} of {result.pages}
          </span>
          <button
            className="btn secondary"
            disabled={page >= result.pages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}
export function AuthorProfile({
  userId,
  guest = false,
  onSignIn = () => {},
  onBack,
  onEdit,
}: {
  userId: number;
  guest?: boolean;
  onSignIn?: () => void;
  onBack: () => void;
  onEdit?: () => void;
}) {
  const [section, setSection] = useState<"recipes" | "following">("recipes");
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    setProfile(null);
    setError("");
    api<ProfileData>(`profiles/${userId}/`)
      .then((p) => {
        if (live) setProfile(p);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [userId]);
  async function follow() {
    if (!profile || busy) return;
    setBusy(true);
    setError("");
    try {
      setProfile(
        await api<ProfileData>(`profiles/${userId}/follow/`, "PUT", {
          following: !profile.isFollowing,
        }),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="author-profile">
      <div className="profile-page-toolbar">
        <a
          className="back-link"
          href="/?view=home"
          onClick={(event) => {
            event.preventDefault();
            onBack();
          }}
        >
          <span aria-hidden="true">←</span> Home
        </a>
        {profile?.isOwner && (
          <a href="/?view=kitchen" className="back-link">
            My kitchen <span aria-hidden="true">→</span>
          </a>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {!profile && !error && <p role="status">Loading profile...</p>}
      {profile && (
        <>
          <header className="cook-profile-header">
            <div className="cook-profile-avatar">
              {profile.avatar ? (
                <img
                  src={profile.avatar}
                  alt={`${profile.display_name || profile.username}'s profile`}
                />
              ) : (
                <span>
                  {(profile.display_name || profile.username)
                    .charAt(0)
                    .toUpperCase()}
                </span>
              )}
            </div>
            <div className="cook-profile-details">
              <div className="cook-profile-title-row">
                <div>
                  <p className="cook-handle">@{profile.username}</p>
                  <h1>{profile.display_name || profile.username}</h1>
                </div>
                <div className="cook-profile-actions">
                  {profile.isOwner
                    ? onEdit && (
                        <button className="btn secondary" onClick={onEdit}>
                          Edit profile
                        </button>
                      )
                    : profile.is_public && (
                        <button
                          className="btn primary"
                          disabled={busy}
                          aria-pressed={profile.isFollowing}
                          onClick={() => (guest ? onSignIn() : void follow())}
                        >
                          {busy
                            ? "Saving..."
                            : profile.isFollowing
                              ? "Following"
                              : "Follow"}
                        </button>
                      )}
                </div>
              </div>
              {(profile.is_public || profile.isOwner) && (
                <>
                  <div className="cook-profile-stats">
                    <span>
                      <strong>{profile.followers ?? 0}</strong> followers
                    </span>
                    <button onClick={() => setSection("following")}>
                      <strong>{profile.following ?? 0}</strong> following
                    </button>
                    {profile.isOwner && (
                      <span className="profile-visibility-note">
                        {profile.is_public
                          ? "Public profile"
                          : "Private profile"}
                      </span>
                    )}
                  </div>
                  {profile.bio && <p className="profile-bio">{profile.bio}</p>}
                  <div className="profile-links">
                    {profile.instagram && (
                      <a
                        href={profile.instagram}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Instagram ↗
                      </a>
                    )}
                    {profile.website && (
                      <a
                        href={profile.website}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Website ↗
                      </a>
                    )}
                  </div>
                </>
              )}
              {!profile.is_public && !profile.isOwner && (
                <p className="profile-bio">
                  This profile is private. You can still browse their shared
                  recipes.
                </p>
              )}
            </div>
          </header>
          <nav className="cook-profile-sections" aria-label="Profile sections">
            <button
              aria-pressed={section === "recipes"}
              onClick={() => setSection("recipes")}
            >
              Recipes
            </button>
            {(profile.is_public || profile.isOwner) && (
              <button
                aria-pressed={section === "following"}
                onClick={() => setSection("following")}
              >
                Following
              </button>
            )}
          </nav>
          {section === "recipes" ? (
            <PublicKitchen key={profile.id} profile={profile} />
          ) : (
            <FollowingKitchens profile={profile} />
          )}
        </>
      )}
    </section>
  );
}

function ProfileEditor({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: (profile: ProfileData) => void;
}) {
  const [pendingPhoto, setPendingPhoto] = useState<File | null>(null);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    let live = true;
    api<ProfileData>("profile/")
      .then((p) => {
        if (live) setProfile(p);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function close() {
    if (
      !busy &&
      (!dirty || window.confirm("Discard your unsaved profile changes?"))
    )
      onClose();
  }
  function change(key: keyof ProfileData, value: string | boolean) {
    setProfile((p) => (p ? { ...p, [key]: value } : p));
    setDirty(true);
    setMessage("");
  }
  async function photo(file?: File) {
    if (file) {
      setError("");
      setPendingPhoto(file);
    }
  }
  async function applyProfilePhoto(file: File) {
    const value = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("The photo could not be read."));
      reader.readAsDataURL(file);
    });
    change("avatar", value);
    setPendingPhoto(null);
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!profile || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const { display_name, bio, avatar, instagram, website, is_public } =
        profile;
      const saved = await api<ProfileData>("profile/", "PUT", {
        display_name,
        bio,
        avatar,
        instagram,
        website,
        is_public,
      });
      setProfile(saved);
      onSaved(saved);
      setDirty(false);
      setMessage("Your profile has been saved.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="profile-edit-page">
      <h1>Edit profile</h1>
      {pendingPhoto && (
        <PhotoEditor
          file={pendingPhoto}
          profile
          onApply={applyProfilePhoto}
          onCancel={() => setPendingPhoto(null)}
        />
      )}
      <div className="profile-editor">
        {error && (
          <p role="alert" className="shared-error">
            {error}
          </p>
        )}
        {!profile && !error && <p role="status">Loading your profile…</p>}
        {profile && (
          <form onSubmit={(e) => void save(e)}>
            <ProfileIdentity profile={profile} />
            <a
              className="btn secondary"
              href={`/?view=profile&cook=${profile.id}`}
            >
              View my public kitchen
            </a>
            <FollowingKitchens profile={profile} />
            <p>
              Choose how you appear to other cooks. Your account email and
              research records are never included in this profile.
            </p>
            <fieldset disabled={busy}>
              <label>
                Profile picture
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void photo(e.target.files?.[0])}
                />
              </label>
              <small>
                JPG, PNG or WebP. Up to 2 MB and 4096 pixels per side.
              </small>
              {profile.avatar && (
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => change("avatar", "")}
                >
                  Remove picture
                </button>
              )}
              <label>
                Display name
                <input
                  value={profile.display_name || ""}
                  maxLength={80}
                  onChange={(e) => change("display_name", e.target.value)}
                  autoComplete="nickname"
                />
              </label>
              <label>
                About your cooking
                <textarea
                  value={profile.bio || ""}
                  maxLength={500}
                  rows={4}
                  placeholder="Tell other cooks about the food you enjoy making."
                  onChange={(e) => change("bio", e.target.value)}
                />
              </label>
              <label>
                Instagram profile link (optional)
                <input
                  type="url"
                  placeholder="https://www.instagram.com/yourname/"
                  value={profile.instagram || ""}
                  onChange={(e) => change("instagram", e.target.value)}
                />
              </label>
              <label>
                Website (optional)
                <input
                  type="url"
                  placeholder="https://example.com"
                  value={profile.website || ""}
                  onChange={(e) => change("website", e.target.value)}
                />
              </label>
              <label className="profile-visibility">
                <input
                  type="checkbox"
                  checked={profile.is_public}
                  onChange={(e) => change("is_public", e.target.checked)}
                />
                Make my profile public so people can see these details and
                follow me.
              </label>
              <p>
                Shared recipes display your username even when your profile is
                private. Making your profile public also shows your photo, bio,
                links and follower counts.
              </p>
            </fieldset>
            <p role="status" aria-live="polite">
              {message}
            </p>
            <div className="button-row profile-form-actions">
              <button
                className="btn primary"
                disabled={busy || !dirty}
                type="submit"
              >
                {busy ? "Saving…" : "Save profile"}
              </button>
              <button
                className="btn secondary"
                type="button"
                disabled={busy}
                onClick={close}
              >
                Close
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}

export function ProfilePage({
  userId,
  signedIn,
  onSignIn,
}: {
  userId?: number;
  signedIn: boolean;
  onSignIn: () => void;
}) {
  const [own, setOwn] = useState<ProfileData | null>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let live = true;
    if (signedIn)
      api<ProfileData>("profile/")
        .then((data) => {
          if (live) setOwn(data);
        })
        .catch((e) => {
          if (live) setError(e.message);
        });
    return () => {
      live = false;
    };
  }, [signedIn]);
  const id = userId || own?.id;
  if (editing)
    return (
      <ProfileEditor
        onClose={() => {
          setEditing(false);
          setVersion((v) => v + 1);
        }}
        onSaved={(data) => {
          setOwn(data);
          setVersion((v) => v + 1);
        }}
      />
    );
  return (
    <section className="profile-route">
      {error && <p role="alert">{error}</p>}
      {id ? (
        <AuthorProfile
          key={`${id}-${version}`}
          userId={id}
          guest={!signedIn}
          onEdit={own?.id === id ? () => setEditing(true) : undefined}
          onSignIn={onSignIn}
          onBack={() => {
            window.location.href = "/?view=home";
          }}
        />
      ) : signedIn ? (
        <p role="status">Loading your profile...</p>
      ) : (
        <button className="btn primary" onClick={onSignIn}>
          Sign in to view your profile
        </button>
      )}
    </section>
  );
}
export function UserSearch() {
  const initial = new URLSearchParams(window.location.search);
  const [query, setQuery] = useState(
    initial.get("view") === "people" ? (initial.get("q") ?? "") : "",
  );
  const [open, setOpen] = useState(
    initial.get("search") === "cooks" || initial.get("view") === "people",
  );
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{
    profiles: ProfileData[];
    total: number;
    pages: number;
  } | null>(null);
  const [error, setError] = useState("");
  const id = useId();
  const searchRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !searchRef.current?.contains(event.target)
      )
        setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);
  useEffect(() => {
    let live = true;
    setResult(null);
    setError("");
    if (!query.trim() || !open) return;
    const timer = window.setTimeout(() => {
      api<{ profiles: ProfileData[]; total: number; pages: number }>(
        `profiles/?q=${encodeURIComponent(query.trim())}&page=${page}`,
      )
        .then((data) => {
          if (live) setResult(data);
        })
        .catch((e) => {
          if (live) setError(e.message);
        });
    }, 250);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [query, page, open]);
  return (
    <div
      className="nav-user-search"
      ref={searchRef}
      onBlur={(event) => {
        // Safari may not focus a clicked link. A null target must not remove
        // that link before its click; outside pointer presses close separately.
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget)
        )
          setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setOpen(false);
          event.stopPropagation();
        }
      }}
    >
      <form
        role="search"
        aria-label="Find a cook"
        onSubmit={(event) => {
          event.preventDefault();
          setOpen(true);
        }}
      >
        <label htmlFor={id} className="visually-hidden">
          Search cooks
        </label>
        <input
          id={id}
          type="search"
          autoComplete="off"
          placeholder="Search cooks"
          value={query}
          autoFocus={
            initial.get("search") === "cooks" ||
            initial.get("view") === "people"
          }
          aria-expanded={open}
          aria-controls={`${id}-results`}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(1);
            setOpen(true);
          }}
        />
      </form>
      {open && (
        <div id={`${id}-results`} className="nav-user-results">
          {!query.trim() ? (
            <p>Find a cook by name or username.</p>
          ) : error ? (
            <p role="alert">{error}</p>
          ) : !result ? (
            <p role="status">Searching...</p>
          ) : !result.total ? (
            <p role="status">No public profiles found.</p>
          ) : (
            <>
              <ul>
                {result.profiles.map((person) => (
                  <li key={person.id}>
                    <a href={`/?view=profile&cook=${person.id}`}>
                      {person.avatar ? (
                        <img src={person.avatar} alt="" />
                      ) : (
                        <span
                          className="search-avatar-initial"
                          aria-hidden="true"
                        >
                          {(person.display_name || person.username)
                            .charAt(0)
                            .toUpperCase()}
                        </span>
                      )}
                      <span>
                        <strong>
                          {person.display_name || person.username}
                        </strong>
                        <small>@{person.username}</small>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
              {result.pages > 1 && (
                <div className="nav-search-pagination">
                  <button
                    type="button"
                    disabled={page === 1}
                    onClick={() => setPage(page - 1)}
                  >
                    Previous
                  </button>
                  <span>
                    {page} / {result.pages}
                  </span>
                  <button
                    type="button"
                    disabled={page === result.pages}
                    onClick={() => setPage(page + 1)}
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

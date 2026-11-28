import { useEffect, useState, useRef } from "react";
import { Heart, Menu, X } from "lucide-react";
import { api } from "../api";
import type { Recipe } from "../types";
import SharedLibrary from "./SharedLibrary";
import { ProfilePage, UserSearch } from "./Profile";
type Featured = { id: string; author: string; recipe: Recipe };
export default function PublicHome({
  onAccount,
  signedIn = false,
  recipes = [],
  onAdd = () => {},
}: {
  onAccount: (mode: "login" | "register") => void;
  signedIn?: boolean;
  recipes?: Recipe[];
  onAdd?: (recipe: Recipe) => void | Promise<void>;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 1100px)");
    const resized = () => {
      if (!query.matches) setMenuOpen(false);
    };
    query.addEventListener("change", resized);
    return () => query.removeEventListener("change", resized);
  }, []);
  useEffect(() => {
    if (!menuOpen) return;
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !headerRef.current?.contains(event.target)
      )
        setMenuOpen(false);
    };
    document.addEventListener("keydown", keydown);
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("keydown", keydown);
      document.removeEventListener("pointerdown", outside);
    };
  }, [menuOpen]);
  const params = new URLSearchParams(window.location.search);
  const page = params.has("shared")
    ? "recipes"
    : params.has("cook")
      ? "profile"
      : params.get("view") === "people"
        ? "home"
        : (params.get("view") ?? "home");
  const [featured, setFeatured] = useState<Featured[]>([]);
  const [error, setError] = useState("");
  const [shortcuts, setShortcuts] = useState<Featured[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let live = true;
    if (page === "home" || page === "about")
      api<{ recipes: Featured[] }>("shared-recipes/")
        .then((data) => {
          if (live) {
            setLoaded(true);
            setShortcuts(data.recipes.slice(0, 3));
            const preferred = [
              "harsh-butter-chicken",
              "harsh-chicken-biryani",
              "harsh-chicken-curry",
              "harsh-chole-bhature",
              "harsh-pyaaz-paranthe",
            ];
            const excluded = new Set([
              "harsh-aalo-sandwiches",
              "harsh-gobhi",
              "harsh-lauki",
            ]);
            setFeatured(
              data.recipes
                .filter((item) => !excluded.has(item.recipe.id))
                .sort((a, b) => {
                  const rank = (id: string) => {
                    const i = preferred.indexOf(id);
                    return i < 0 ? preferred.length : i;
                  };
                  return rank(a.recipe.id) - rank(b.recipe.id);
                })
                .slice(0, 6),
            );
          }
        })
        .catch(() => {
          if (live)
            setError(
              "Recipes are temporarily unavailable. You can try the recipe catalogue again shortly.",
            );
        });
    return () => {
      live = false;
    };
  }, [page]);
  const hero =
    featured.find((item) =>
      item.recipe.title.toLowerCase().includes("biryani"),
    ) ?? featured[0];
  return (
    <main className="public-home">
      <header
        ref={headerRef}
        className={`public-header ${menuOpen ? "menu-open" : ""}`}
      >
        <a className="public-wordmark" href="/?view=home">
          mise en palm
        </a>
        <button
          ref={menuButtonRef}
          className="public-menu-toggle"
          aria-label={menuOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={menuOpen}
          aria-controls="public-navigation"
          onClick={() => setMenuOpen((current) => !current)}
        >
          {menuOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
        <nav id="public-navigation" aria-label="Main navigation">
          <a
            href="/?view=home"
            aria-current={page === "home" ? "page" : undefined}
          >
            Home
          </a>
          <a
            href="/?view=recipes"
            aria-current={page === "recipes" ? "page" : undefined}
          >
            Recipes
          </a>
          <a
            href="/?view=about"
            aria-current={page === "about" ? "page" : undefined}
          >
            About
          </a>
          <UserSearch />
          {signedIn ? (
            <a className="btn primary" href="/?view=kitchen">
              My kitchen
            </a>
          ) : (
            <>
              <button
                className="btn secondary"
                onClick={() => {
                  setMenuOpen(false);
                  onAccount("login");
                }}
              >
                Sign in
              </button>
              <button
                className="btn primary"
                onClick={() => {
                  setMenuOpen(false);
                  onAccount("register");
                }}
              >
                Create account
              </button>
            </>
          )}
        </nav>
      </header>
      {page === "profile" ? (
        <ProfilePage
          userId={Number(params.get("cook")) || undefined}
          signedIn={signedIn}
          onSignIn={() => onAccount("login")}
        />
      ) : page === "recipes" ? (
        <>
          <section className="public-page-heading">
            <p className="recipe-category">
              Find something you will enjoy making
            </p>
            <h1>The recipe collection</h1>
            <p>
              Explore recipes from other kitchens. Open a recipe for
              ingredients, instructions and the conversation around it.
            </p>
          </section>
          <SharedLibrary
            recipes={recipes}
            guest={!signedIn}
            inline
            onAdd={onAdd}
            onClose={() => {}}
            onSignIn={() => onAccount("login")}
          />
        </>
      ) : page === "about" ? (
        <section className="public-about">
          <div className="about-intro">
            <div className="about-intro-copy">
              <p className="recipe-category">About Mise en Palm</p>
              <h1>
                Made for the way
                <br />
                you cook at home.
              </h1>
              <p>
                Mise en Palm brings recipes and cooking controls together.
                Browse the collection, keep your own recipes and choose which
                ones to share.
              </p>
            </div>
            <img
              className="about-story-photo"
              src={hero?.recipe.image ?? "/media/samples/butter-chicken.jpg"}
              alt={hero?.recipe.title ?? "Butter chicken"}
            />
          </div>
          <div className="public-how">
            <div>
              <article>
                <h2>Keep your recipes together</h2>
                <p>
                  Save recipes, organise ingredients and plan meals from your
                  own library.
                </p>
              </article>
              <article>
                <h2>Cook at your own pace</h2>
                <p>
                  The cooking view shows 1 instruction at a time with
                  ingredients, read-aloud controls and timers.
                </p>
              </article>
              <article>
                <h2>Choose your controls</h2>
                <p>
                  Use hand gestures, voice or touch. An open palm advances the
                  recipe and a fist goes back. Thumbs up opens the timer
                  control. Pointing with 1 finger scrolls the cooking page.
                </p>
              </article>
            </div>
          </div>
          <p>
            This project is being developed by Harsh Das as part of his HCI
            research into distinguishing deliberate commands from ordinary
            cooking movements.
          </p>
          <a className="btn primary" href="/?view=recipes">
            Browse recipes
          </a>
        </section>
      ) : (
        <>
          <section className="public-introduction">
            <div>
              <p className="recipe-category">Homemade recipes</p>
              <h1>Recipes to cook at home.</h1>
              <p>
                Family favourites, weekend meals and recipes worth coming back
                to. Find something you want to make, then let Mise en Palm help
                you follow each step.
              </p>
              <form className="home-recipe-search" action="/" method="get">
                <input type="hidden" name="view" value="recipes" />
                <label className="visually-hidden" htmlFor="home-recipe-search">
                  Search recipes
                </label>
                <input
                  id="home-recipe-search"
                  name="q"
                  placeholder="Search for a dish or ingredient"
                />
                <button className="btn primary" type="submit">
                  Search recipes
                </button>
              </form>
              <nav
                className="home-recipe-shortcuts"
                aria-label="Recipe shortcuts"
              >
                {shortcuts.map((item) => (
                  <a key={item.id} href={`/?shared=${item.id}`}>
                    {item.recipe.title}
                  </a>
                ))}
                <a href="/?view=recipes">All recipes</a>
              </nav>
            </div>
          </section>
          <section className="home-recipe-section">
            <div className="home-section-heading">
              <div>
                <p className="recipe-category">A few to get you started</p>
                <h2>From the recipe collection</h2>
              </div>
              <a href="/?view=recipes">View all recipes</a>
            </div>
            {error && <p role="status">{error}</p>}
            {!featured.length && !error && !loaded && (
              <p role="status">Loading recipes...</p>
            )}
            {loaded && !featured.length && !error && (
              <p>No shared recipes yet.</p>
            )}
            <div className="home-featured-grid">
              {featured.map((item) => (
                <a
                  className="home-recipe-card"
                  href={`/?shared=${item.id}`}
                  key={item.id}
                >
                  <img
                    src={item.recipe.image}
                    alt={item.recipe.title}
                    loading="lazy"
                  />
                  <div>
                    <p className="recipe-category">{item.recipe.category}</p>
                    <h3>{item.recipe.title}</h3>
                    <p>
                      {item.recipe.minutes} min · {item.recipe.servings}{" "}
                      servings
                    </p>
                  </div>
                </a>
              ))}
            </div>
          </section>
          <section className="home-cooking-note">
            <div>
              <p className="recipe-category">When it is time to cook</p>
              <h2>Follow the recipe without reaching for the screen.</h2>
              <p>
                Open the cooking view for clear steps, timers and a choice of
                gesture, voice or touch controls.
              </p>
            </div>
            <a href="/?view=about" className="btn secondary">
              See how it works
            </a>
          </section>
        </>
      )}
      <footer className="public-footer">
        <span className="footer-credit">
          Made with{" "}
          <Heart
            className="footer-heart"
            size={14}
            role="img"
            aria-label="love"
          />{" "}
          by{" "}
          <a
            href="https://www.linkedin.com/in/harshdas05/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Harsh
          </a>
        </span>
        <nav aria-label="Footer navigation">
          <a href="/?view=recipes">Recipes</a>
          <a href="/?view=about">About</a>
          {signedIn ? (
            <a href="/?view=kitchen">My kitchen</a>
          ) : (
            <button
              className="author-link"
              onClick={() => {
                setMenuOpen(false);
                onAccount("login");
              }}
            >
              Sign in
            </button>
          )}
        </nav>
        <span>MISE EN PALM</span>
      </footer>
    </main>
  );
}

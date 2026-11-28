import OwnRecipeDiscussion from "./components/OwnRecipeDiscussion";
import { UserSearch, type ProfileData } from "./components/Profile";
import RecipePhotos from "./components/RecipePhotos";
import SharedLibrary from "./components/SharedLibrary";
import SaveFeedback from "./components/SaveFeedback";
import { useMobileNavigation } from "./hooks/useMobileNavigation";
import { readStorage, ingredientQuantity } from "./lib";
import { useWorkspaceSync } from "./hooks/useWorkspaceSync";
import {
  api,
  downloadRecipeDocument,
  readWordRecipes,
  type User,
  type Workspace,
} from "./api";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  ChefHat,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FolderHeart,
  Grid2X2,
  Hand,
  Heart,
  Home,
  LayoutList,
  Menu,
  Minus,
  Plus,
  Search,
  Settings2,
  ShoppingBasket,
  SlidersHorizontal,
  Upload,
  Users,
  X,
  Activity,
  Pencil,
} from "lucide-react";
import type { Recipe, ResearchEvent, Settings } from "./types";
import { categories } from "./data";
import { asset, download, makeEvent, validateRecipes } from "./lib";
import Modal from "./components/Modal";
import RecipeEditor from "./components/RecipeEditor";
import Cooking from "./components/Cooking";
import ResearchTrial from "./components/ResearchTrial";
type Page =
  "recipes" | "favorites" | "collections" | "planner" | "shopping" | "research";
type Plan = Record<string, string[]>;
const pageLabels: Record<Page, string> = {
  recipes: "My recipes",
  favorites: "Favorites",
  collections: "Collections",
  planner: "Meal planner",
  shopping: "Shopping list",
  research: "Kitchen journal",
};
const navItems = [
  { id: "recipes", label: "My recipes", icon: BookOpen },
  { id: "favorites", label: "Favorites", icon: Heart },
  { id: "collections", label: "Collections", icon: FolderHeart },
  { id: "planner", label: "Meal planner", icon: CalendarDays },
  { id: "shopping", label: "Shopping list", icon: ShoppingBasket },
] as const;
function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function monday(offset: number) {
  const date = new Date();
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7) + offset * 7);
  date.setHours(12, 0, 0, 0);
  return date;
}
export default function App({
  initialWorkspace,
  user,
  onLogout,
}: {
  initialWorkspace: Workspace;
  user: User;
  onLogout: () => Promise<void>;
}) {
  const [recipes, setRecipes] = useState<Recipe[]>(initialWorkspace.recipes);
  const [settings, setSettings] = useState<Settings>(initialWorkspace.settings);
  const [events, setEvents] = useState<ResearchEvent[]>(
    initialWorkspace.events,
  );
  const [plan, setPlan] = useState<Plan>(() =>
    Object.fromEntries(
      Object.entries(initialWorkspace.plan).map(([day, meals]) => [
        day,
        Array.isArray(meals) ? meals : [meals],
      ]),
    ),
  );
  const [shoppingChecked, setShoppingChecked] = useState<string[]>(
    initialWorkspace.shoppingChecked,
  );
  const state = useMemo(
    () => ({ recipes, settings, events, plan, shoppingChecked }),
    [recipes, settings, events, plan, shoppingChecked],
  );
  const sync = useWorkspaceSync(state, initialWorkspace.revision);
  const [page, setPage] = useState<Page>("recipes");
  const [category, setCategory] = useState("All recipes");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("recent");
  const [list, setList] = useState(false);
  const [quickOnly, setQuickOnly] = useState(false);
  const [selected, setSelected] = useState<Recipe | null>(null);
  const [servings, setServings] = useState(2);
  const [cooking, setCooking] = useState<Recipe | null>(null);
  const [editor, setEditor] = useState<Recipe | "new" | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [shareSource, setShareSource] = useState("");
  const [showShared, setShowShared] = useState(() =>
    new URLSearchParams(window.location.search).has("shared"),
  );
  const [profile, setProfile] = useState<ProfileData | null>(null);
  useEffect(() => {
    let live = true;
    api<ProfileData>("profile/")
      .then((p) => {
        if (live) setProfile(p);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [user.id]);
  const [notice, setNotice] = useState("");
  const [mobileNav, setMobileNav] = useState(false);
  const { sidebarRef, isMobile } = useMobileNavigation(mobileNav, () =>
    setMobileNav(false),
  );
  const [week, setWeek] = useState(0);
  const [planDay, setPlanDay] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [condition, setCondition] = useState("Normal kitchen");
  const session = useRef(crypto.randomUUID());
  const importRef = useRef<HTMLInputElement>(null);
  const wordImportRef = useRef<HTMLInputElement>(null);
  const [importDrafts, setImportDrafts] = useState<Recipe[] | null>(null);
  const [documentBusy, setDocumentBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const noticeFn = useCallback((text: string) => {
    clearTimeout(timer.current);
    setNotice(text);
    timer.current = setTimeout(() => setNotice(""), 6500);
  }, []);
  useEffect(() => {
    if (sync.error) noticeFn(sync.error);
  }, [sync.error, noticeFn]);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const log = useCallback((type: string, data: Partial<ResearchEvent> = {}) => {
    if (!settingsRef.current.logging) return;
    setEvents((e) =>
      [makeEvent(session.current, type, data), ...e].slice(0, 10000),
    );
  }, []);
  const featured = recipes.find((r) => r.id === settings.featuredRecipeId);
  const favorites = recipes.filter((r) => r.favorite).length;
  const filtered = useMemo(
    () =>
      recipes
        .filter(
          (r) =>
            (page !== "favorites" || r.favorite) &&
            (category === "All recipes" || r.category === category) &&
            (!quickOnly || r.minutes <= 30) &&
            `${r.title} ${r.description} ${r.ingredients.map((i) => i.name).join(" ")}`
              .toLowerCase()
              .includes(search.toLowerCase()),
        )
        .sort((a, b) =>
          sort === "title"
            ? a.title.localeCompare(b.title)
            : sort === "time"
              ? a.minutes - b.minutes
              : 0,
        ),
    [recipes, page, category, search, sort, quickOnly],
  );
  const days = Array.from({ length: 7 }, (_, n) => {
    const d = monday(week);
    d.setDate(d.getDate() + n);
    return d;
  });
  const planned = days.map((day) => ({
    key: dateKey(day),
    recipes: (plan[dateKey(day)] ?? [])
      .map((id) => recipes.find((r) => r.id === id))
      .filter((r): r is Recipe => Boolean(r)),
  }));
  const groceries = useMemo(() => {
    const map = new Map<
      string,
      { amount: number; unit: string; name: string; quantityText?: string }
    >();
    for (const recipe of planned.flatMap((day) => day.recipes)) {
      recipe?.ingredients.forEach((i) => {
        const key = `${i.name}|${i.unit}${i.quantityText ? `|${recipe.id}|${i.quantityText}` : ""}`;
        const existing = map.get(key);
        map.set(key, { ...i, amount: i.amount + (existing?.amount ?? 0) });
      });
    }
    return [...map.entries()];
  }, [recipes, plan, week]);
  async function visitProfile() {
    if (await sync.flush())
      window.location.href = `/?view=profile&cook=${user.id}`;
  }
  function openRecipe(r: Recipe) {
    setMobileNav(false);
    setServings(r.servings);
    setSelected(r);
  }
  function favorite(id: string) {
    setRecipes((rs) =>
      rs.map((r) => (r.id === id ? { ...r, favorite: !r.favorite } : r)),
    );
  }
  function navigate(p: Page) {
    setPage(p);
    setCategory("All recipes");
    setSearch("");
    setMobileNav(false);
  }
  function saveRecipe(r: Recipe) {
    setRecipes((rs) =>
      rs.some((x) => x.id === r.id)
        ? rs.map((x) => (x.id === r.id ? r : x))
        : [r, ...rs],
    );
    setEditor(null);
    setSelected(null);
    setImportDrafts((drafts) =>
      drafts ? drafts.filter((draft) => draft.id !== r.id) : null,
    );
    noticeFn("Recipe updated. Saving to your account.");
    log("recipe_saved", { recipeId: r.id });
  }
  async function importRecipes(file: File) {
    try {
      if (file.size > 5_000_000)
        throw new Error("Please choose a JSON file smaller than 5 MB.");
      const data: unknown = JSON.parse(await file.text());
      const imported = Array.isArray(data)
        ? data
        : (data as { recipes?: unknown })?.recipes;
      if (!validateRecipes(imported))
        throw new Error(
          "This file does not contain valid Mise en Palm recipes.",
        );
      setRecipes((rs) => {
        const known = new Set(rs.map((r) => r.id));
        return [...imported.filter((r) => !known.has(r.id)), ...rs];
      });
      noticeFn("Recipes imported. Existing recipes were kept.");
    } catch (error) {
      noticeFn((error as Error).message);
    }
  }
  async function exportDocument(items: Recipe[], format: "docx" | "pdf") {
    if (documentBusy) return;
    setDocumentBusy(true);
    try {
      await downloadRecipeDocument(items, format);
      noticeFn("Your recipe document is ready.");
    } catch (error) {
      noticeFn((error as Error).message);
    } finally {
      setDocumentBusy(false);
    }
  }
  async function importWord(file: File) {
    if (documentBusy) return;
    setDocumentBusy(true);
    try {
      if (!file.name.toLowerCase().endsWith(".docx") || file.size > 5_000_000)
        throw new Error("Choose a Mise en Palm Word document under 5 MB.");
      const drafts = await readWordRecipes(file);
      if (!validateRecipes(drafts))
        throw new Error("The Word document contains invalid recipe details.");
      if (recipes.length + drafts.length > 500)
        throw new Error(
          "These recipes would exceed the library limit of 500 recipes.",
        );
      setShowSettings(false);
      setSelected(null);
      setImportDrafts(drafts);
    } catch (error) {
      noticeFn((error as Error).message);
    } finally {
      setDocumentBusy(false);
    }
  }
  function exportRecipes() {
    download("mise-en-palm-recipes.json", { version: 1, recipes });
    noticeFn("Recipe backup downloaded.");
  }
  if (cooking)
    return (
      <>
        <div className="cooking-save-feedback">
          <SaveFeedback
            error={sync.error}
            requiresReload={sync.requiresReload}
            saving={sync.status === "saving"}
            retry={sync.flush}
            onExport={() => download("mise-en-palm-unsaved-backup.json", state)}
          />
        </div>
        <Cooking
          recipe={cooking}
          servings={servings}
          settings={settings}
          log={log}
          onClose={() => setCooking(null)}
          onNotice={noticeFn}
        />
        {notice && (
          <div className="toast" role="status">
            {notice}
            <button
              aria-label="Dismiss notification"
              onClick={() => setNotice("")}
            >
              <X size={16} />
            </button>
          </div>
        )}
      </>
    );
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <div
        className={`sidebar-scrim ${mobileNav ? "visible" : ""}`}
        onClick={() => setMobileNav(false)}
      />
      <aside
        className={`sidebar ${mobileNav ? "open" : ""}`}
        id="primary-sidebar"
        ref={sidebarRef}
        inert={isMobile && !mobileNav}
        role={isMobile && mobileNav ? "dialog" : undefined}
        aria-modal={isMobile && mobileNav ? true : undefined}
        aria-label="Kitchen navigation"
      >
        <div className="sidebar-heading">
          <a className="brand" href="/?view=home">
            <span>
              mise en palm<small>RECIPES & HANDS-FREE COOKING</small>
            </span>
          </a>
          {isMobile && (
            <button
              className="icon-btn sidebar-close"
              aria-label="Close navigation"
              onClick={() => setMobileNav(false)}
            >
              <X size={22} aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="workspace-label">YOUR KITCHEN</div>
        <nav aria-label="Main navigation">
          <div className="sidebar-user-search">
            <UserSearch />
          </div>
          <a className="nav-item home-nav-link" href="/?view=home">
            <Home size={19} strokeWidth={1.7} />
            <span>Home</span>
          </a>
          {navItems.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`nav-item ${page === id ? "active" : ""}`}
              aria-current={page === id ? "page" : undefined}
              onClick={() => navigate(id)}
            >
              <Icon size={19} strokeWidth={1.7} />
              <span>{label}</span>
              {id === "recipes" && <small>{recipes.length}</small>}
              {id === "favorites" && <small>{favorites}</small>}
            </button>
          ))}
          <button
            className="nav-item"
            onClick={() => {
              setMobileNav(false);
              setShareSource("");
              setShowShared(true);
            }}
          >
            <Users size={19} strokeWidth={1.7} />
            <span>Shared recipes</span>
          </button>
        </nav>
        <button
          className="nav-item"
          onClick={() => {
            setMobileNav(false);
            void visitProfile();
          }}
        >
          <Users size={19} />
          <span>My profile</span>
        </button>
        <div className="sidebar-divider" />
        <div className="workspace-label">RESEARCH</div>
        <button
          className={`nav-item ${page === "research" ? "active" : ""}`}
          onClick={() => navigate("research")}
        >
          <Activity size={19} />
          <span>Kitchen journal</span>
        </button>
        <div className="sidebar-bottom">
          <div className="hands-card">
            <div>
              <span className="hand-badge">
                <Hand size={22} />
              </span>
            </div>
            <h3>
              Good food.
              <br />
              Free hands.
            </h3>
            <p>Let your gestures do the talking while you do the cooking.</p>
            <button
              disabled={!recipes.length}
              onClick={() => {
                openRecipe(recipes[0]);
              }}
            >
              Try hands-free cooking <ArrowRight size={15} />
            </button>
          </div>
          <button
            className="nav-item"
            onClick={() => {
              setMobileNav(false);
              setShowSettings(true);
            }}
          >
            <Settings2 size={18} />
            <span>Kitchen settings</span>
          </button>
          <button
            className="profile sidebar-profile-link"
            onClick={() => void visitProfile()}
            aria-label="Open my profile"
          >
            <span className="sidebar-avatar">
              {profile?.avatar ? (
                <img src={profile.avatar} alt="" />
              ) : (
                (profile?.display_name || user.username).charAt(0).toUpperCase()
              )}
            </span>
            <div>
              {user.username}
              <small>Personal account</small>
            </div>
          </button>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumbs">
            <button
              className="icon-btn mobile-menu"
              aria-label="Open navigation"
              aria-expanded={mobileNav}
              aria-controls="primary-sidebar"
              onClick={() => setMobileNav(true)}
            >
              <Menu size={22} />
            </button>
            <span>Your kitchen</span>
            <ChevronRight size={13} />
            <strong>{pageLabels[page]}</strong>
          </div>
          <div className="topbar-right">
            <button
              className="btn text"
              onClick={async () => {
                if (!(await sync.flush())) {
                  noticeFn(
                    "Your changes have not been saved. Export a backup before signing out.",
                  );
                  return;
                }
                try {
                  await onLogout();
                } catch (err) {
                  noticeFn((err as Error).message);
                }
              }}
            >
              Sign out
            </button>
            <button
              className="avatar"
              aria-label="Open my profile"
              onClick={() => {
                setMobileNav(false);
                void visitProfile();
              }}
            >
              {profile?.avatar ? (
                <img src={profile.avatar} alt="" />
              ) : (
                (profile?.display_name || user.username).charAt(0).toUpperCase()
              )}
            </button>
          </div>
        </header>
        <main id="main" className="main-content" tabIndex={-1}>
          <SaveFeedback
            error={sync.error}
            requiresReload={sync.requiresReload}
            saving={sync.status === "saving"}
            retry={sync.flush}
            onExport={() => download("mise-en-palm-unsaved-backup.json", state)}
          />
          <div className="page-heading">
            <div>
              <div className="eyebrow">YOUR RECIPES</div>
              <h1>
                {page === "recipes"
                  ? "My recipes"
                  : page === "favorites"
                    ? "Favorites"
                    : page === "collections"
                      ? "Collections"
                      : page === "planner"
                        ? "Meal planner"
                        : page === "shopping"
                          ? "Shopping list"
                          : "Kitchen journal"}
              </h1>
              <p>
                {page === "recipes"
                  ? "Browse, organize and cook your saved recipes."
                  : page === "favorites"
                    ? "Recipes you’ve marked as favorites."
                    : page === "collections"
                      ? "Browse recipes by collection."
                      : page === "planner"
                        ? "Plan meals for each day of the week."
                        : page === "shopping"
                          ? "Everything you need for the meals in your weekly plan."
                          : "Keep a record of how hands-free cooking works in your real kitchen."}
              </p>
            </div>
            {["recipes", "favorites", "collections"].includes(page) && (
              <div className="recipe-heading-actions">
                <button
                  className="btn secondary"
                  disabled={documentBusy}
                  onClick={() => wordImportRef.current?.click()}
                >
                  <Upload size={16} /> Import Word recipe
                </button>
                <button
                  className="btn primary add-recipe"
                  onClick={() => setEditor("new")}
                >
                  <Plus size={18} /> Add recipe
                </button>
              </div>
            )}
          </div>
          {(page === "recipes" || page === "favorites") && (
            <>
              {page === "recipes" &&
                featured &&
                !search &&
                category === "All recipes" &&
                !quickOnly && (
                  <section className="feature-banner">
                    <div className="feature-copy">
                      <span className="pill">FEATURED RECIPE</span>
                      <h2>{featured.title}</h2>
                      <p>{featured.description}</p>
                      <button
                        className="btn dark"
                        onClick={() => openRecipe(featured)}
                      >
                        View recipe <ArrowRight size={17} />
                      </button>
                      <div className="feature-meta">
                        <span className="feature-meta-item">
                          <Clock size={14} aria-hidden="true" />{" "}
                          {featured.minutes} min
                        </span>
                        <span className="feature-meta-item">
                          <Hand size={14} aria-hidden="true" /> Hands-free
                          friendly
                        </span>
                      </div>
                    </div>
                    <div className="feature-image">
                      <img src={featured.image} alt={featured.title} />
                    </div>
                  </section>
                )}
              {page === "recipes" && recipes.length > 0 && (
                <div className="featured-recipe-choice">
                  <label htmlFor="featured-recipe">Featured recipe</label>
                  <select
                    id="featured-recipe"
                    value={featured?.id ?? ""}
                    onChange={(event) =>
                      setSettings((current) => ({
                        ...current,
                        featuredRecipeId: event.target.value,
                      }))
                    }
                  >
                    <option value="">None</option>
                    {recipes.map((recipe) => (
                      <option key={recipe.id} value={recipe.id}>
                        {recipe.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <section className="recipe-section">
                <div className="section-title">
                  <h2>
                    {page === "favorites" ? "Your favorites" : "Recipes"}{" "}
                    <span>{filtered.length}</span>
                  </h2>
                  <div className="view-toggle">
                    <button
                      aria-label="Grid view"
                      aria-pressed={!list}
                      className={!list ? "selected" : ""}
                      onClick={() => setList(false)}
                    >
                      <Grid2X2 size={17} />
                    </button>
                    <button
                      aria-label="List view"
                      aria-pressed={list}
                      className={list ? "selected" : ""}
                      onClick={() => setList(true)}
                    >
                      <LayoutList size={18} />
                    </button>
                  </div>
                </div>
                <div className="recipe-tools">
                  <div className="search-box">
                    <Search size={18} />
                    <input
                      aria-label="Search recipes"
                      placeholder="Find your next favorite…"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                    {search && (
                      <button
                        aria-label="Clear search"
                        onClick={() => setSearch("")}
                      >
                        <X size={16} />
                      </button>
                    )}
                  </div>
                  <div className="sort-controls">
                    <button
                      className={`btn filter-btn ${quickOnly ? "enabled" : ""}`}
                      aria-pressed={quickOnly}
                      onClick={() => setQuickOnly((v) => !v)}
                    >
                      <SlidersHorizontal size={16} />
                      {quickOnly ? "Under 30 min" : "Quick recipes"}
                    </button>
                    <label className="sort-label">
                      <select
                        aria-label="Sort recipes"
                        value={sort}
                        onChange={(e) => setSort(e.target.value)}
                      >
                        <option value="recent">Recently added</option>
                        <option value="title">Name A-Z</option>
                        <option value="time">Cooking time</option>
                      </select>
                      <ChevronDown size={14} />
                    </label>
                  </div>
                </div>
                <div className="category-tabs" aria-label="Recipe collections">
                  {categories.map((c) => (
                    <button
                      key={c}
                      className={category === c ? "active" : ""}
                      aria-pressed={category === c}
                      onClick={() => setCategory(c)}
                    >
                      {c === "All recipes" && <BookOpen size={14} />} {c}
                    </button>
                  ))}
                </div>
                {filtered.length ? (
                  <div className={`recipe-grid ${list ? "list-view" : ""}`}>
                    {filtered.map((r, n) => (
                      <article
                        className="recipe-card"
                        key={r.id}
                        style={{ animationDelay: `${n * 45}ms` }}
                      >
                        <button
                          className="recipe-photo"
                          onClick={() => openRecipe(r)}
                          aria-label={`View ${r.title}`}
                          style={{ background: r.color }}
                        >
                          <img src={r.image} alt={r.title} loading="lazy" />
                          <span className="photo-time">
                            <Clock size={12} />
                            {r.minutes} min
                          </span>
                        </button>
                        <button
                          className={`favorite-btn ${r.favorite ? "is-favorite" : ""}`}
                          aria-label={`${r.favorite ? "Remove" : "Add"} ${r.title} ${r.favorite ? "from" : "to"} favorites`}
                          aria-pressed={r.favorite}
                          onClick={() => favorite(r.id)}
                        >
                          <Heart
                            size={17}
                            fill={r.favorite ? "currentColor" : "none"}
                          />
                        </button>
                        <div className="recipe-card-body">
                          <span className="recipe-category">{r.category}</span>
                          <button
                            className="recipe-title"
                            onClick={() => openRecipe(r)}
                          >
                            <h3>{r.title}</h3>
                          </button>
                          <div className="card-bottom">
                            <span>
                              <Users size={13} /> {r.servings} servings
                            </span>
                            <span>
                              <Hand size={13} /> Hands-free ready
                            </span>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="empty-state">
                    <Search size={32} />
                    <h3>No recipes here just yet.</h3>
                    <p>Try a different search or add something you love.</p>
                    <button
                      className="btn secondary"
                      onClick={() => {
                        setSearch("");
                        setCategory("All recipes");
                        setQuickOnly(false);
                      }}
                    >
                      Reset filters
                    </button>
                  </div>
                )}
              </section>
              <div className="bottom-note">
                <p>Use gestures or voice commands while cooking.</p>
                <button
                  onClick={() => {
                    setMobileNav(false);
                    setShowSettings(true);
                  }}
                >
                  Cooking settings <ArrowRight size={14} />
                </button>
              </div>
            </>
          )}
          {page === "collections" && (
            <div className="collection-grid">
              {categories.slice(1).map((c, n) => {
                const collection = recipes.filter((r) => r.category === c);
                return (
                  <button
                    className={`collection-card collection-${n}`}
                    key={c}
                    onClick={() => {
                      setPage("recipes");
                      setCategory(c);
                    }}
                  >
                    <div className="collection-images">
                      {collection.slice(0, 2).map((r) => (
                        <img key={r.id} src={r.image} alt="" />
                      ))}
                    </div>
                    <div>
                      <FolderHeart size={22} />
                      <h2>{c}</h2>
                      <span>
                        {collection.length} recipes <ArrowRight size={17} />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
          {(page === "planner" || page === "shopping") && (
            <>
              <div className="week-heading">
                <div>
                  <CalendarDays size={20} />
                  <h2>
                    {days[0].toLocaleDateString("en-US", {
                      month: "long",
                      day: "numeric",
                    })}{" "}
                    -{" "}
                    {days[6].toLocaleDateString("en-US", {
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </h2>
                </div>
                <div>
                  <button
                    className="icon-btn"
                    aria-label="Previous week"
                    onClick={() => setWeek((w) => w - 1)}
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button className="btn text" onClick={() => setWeek(0)}>
                    This week
                  </button>
                  <button
                    className="icon-btn"
                    aria-label="Next week"
                    onClick={() => setWeek((w) => w + 1)}
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              </div>
              {page === "planner" ? (
                <div className="planner-grid">
                  {days.map((d, n) => {
                    const meals = planned[n].recipes;
                    const key = dateKey(d);
                    return (
                      <article
                        className={`day-card ${key === dateKey(new Date()) ? "today" : ""}`}
                        key={key}
                      >
                        <div className="day-label">
                          <span>
                            {d.toLocaleDateString("en-US", { weekday: "long" })}
                          </span>
                          <strong>{d.getDate()}</strong>
                        </div>
                        {meals.map((r, mealIndex) => (
                          <div key={`${r.id}-${mealIndex}`}>
                            <button
                              className="planned-recipe"
                              onClick={() => openRecipe(r)}
                            >
                              <img src={r.image} alt="" />
                              <h3>{r.title}</h3>
                              <span>
                                {r.minutes} minutes · {r.servings} servings
                              </span>
                            </button>
                            <div className="day-actions">
                              <button
                                aria-label={`Remove ${r.title} from ${d.toLocaleDateString()}`}
                                onClick={() =>
                                  setPlan((current) => {
                                    const remaining = (
                                      current[key] ?? []
                                    ).filter((_, index) => index !== mealIndex);
                                    const next = { ...current };
                                    if (remaining.length) next[key] = remaining;
                                    else delete next[key];
                                    return next;
                                  })
                                }
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        ))}
                        <button
                          className="plan-add"
                          onClick={() => setPlanDay(key)}
                        >
                          <Plus size={24} />
                          <span>Add recipe</span>
                        </button>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="shopping-panel">
                  {groceries.length ? (
                    <>
                      <div className="shopping-heading">
                        <h2>{groceries.length} ingredients for your week</h2>
                        <button
                          className="btn secondary"
                          onClick={() =>
                            download(
                              "mise-en-palm-shopping.json",
                              groceries.map(([, i]) => i),
                            )
                          }
                        >
                          <Download size={16} /> Export list
                        </button>
                      </div>
                      <div className="grocery-list">
                        {groceries.map(([key, i]) => (
                          <label
                            key={key}
                            className={
                              shoppingChecked.includes(key) ? "checked" : ""
                            }
                          >
                            <input
                              type="checkbox"
                              checked={shoppingChecked.includes(key)}
                              onChange={() =>
                                setShoppingChecked((c) =>
                                  c.includes(key)
                                    ? c.filter((x) => x !== key)
                                    : [...c, key],
                                )
                              }
                            />
                            <span>{i.name}</span>
                            <strong>{ingredientQuantity(i)}</strong>
                          </label>
                        ))}
                      </div>
                      <p className="muted-text small">
                        Quantities use each recipe’s original servings. Check
                        your pantry before you shop.
                      </p>
                    </>
                  ) : (
                    <div className="empty-state">
                      <ShoppingBasket size={38} />
                      <h3>No meals planned for this week.</h3>
                      <p>
                        Add recipes to your meal planner and we’ll gather the
                        ingredients here.
                      </p>
                      <button
                        className="btn primary"
                        onClick={() => navigate("planner")}
                      >
                        Plan your week <ArrowRight size={17} />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
          {page === "research" && (
            <div className="journal">
              <div className="journal-stats">
                <div>
                  <span>Recorded events</span>
                  <strong>{events.length}</strong>
                </div>
                <div>
                  <span>Gesture commands</span>
                  <strong>
                    {
                      events.filter(
                        (e) => e.type === "command" && e.source === "gesture",
                      ).length
                    }
                  </strong>
                </div>
                <div>
                  <span>Marked accidents</span>
                  <strong>
                    {
                      events.filter((e) => e.type === "breakdown_reported")
                        .length
                    }
                  </strong>
                </div>
                <div>
                  <span>Completed cooks</span>
                  <strong>
                    {
                      events.filter((e) => e.type === "cooking_completed")
                        .length
                    }
                  </strong>
                </div>
              </div>
              <section className="journal-note">
                <div>
                  <h2>How did it go?</h2>
                  <p>
                    Record lighting, distance, sleeves, hand coating, noise and
                    any breakdowns or workarounds.
                  </p>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!settings.logging) {
                      noticeFn(
                        "Enable research logging in settings to save a note.",
                      );
                      return;
                    }
                    log("field_note", { details: { note, condition } });
                    setNote("");
                    noticeFn("Observation added. Saving to your account.");
                  }}
                >
                  <label>
                    Cooking conditions
                    <input
                      value={condition}
                      onChange={(e) => setCondition(e.target.value)}
                      placeholder="Dim light, 1 metre, wet hands…"
                    />
                  </label>
                  <label>
                    Your observation
                    <textarea
                      required
                      rows={3}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="What worked? What got in the way?"
                    />
                  </label>
                  <button className="btn primary" type="submit">
                    Save observation <Check size={16} />
                  </button>
                </form>
                <div className="trial-wrapper">
                  <ResearchTrial
                    onRecord={(details) => {
                      if (!settings.logging) {
                        noticeFn(
                          "Enable research logging in settings to record trials.",
                        );
                        return;
                      }
                      log("recognition_trial", {
                        details: {
                          ...details,
                          dwellMs: settings.dwell,
                          cooldownMs: settings.cooldown,
                          confidenceThreshold: settings.confidence,
                        },
                      });
                      noticeFn("Trial added. Saving to your account.");
                    }}
                  />
                </div>
              </section>
              <section className="event-panel">
                <div className="section-title">
                  <h2>Your cooking history</h2>
                  <button
                    className="btn secondary"
                    onClick={() =>
                      download("mise-en-palm-research.json", {
                        version: 1,
                        exportedAt: new Date().toISOString(),
                        settings,
                        events,
                      })
                    }
                  >
                    <Download size={16} /> Export research log
                  </button>
                </div>
                <p className="muted-text small">
                  Account events and self-reported observations; these counts do
                  not measure recognition accuracy. Most recent 100 shown;
                  export includes all retained events (up to 10,000).
                </p>
                {events.length ? (
                  <div className="event-table">
                    <table>
                      <thead>
                        <tr>
                          <th>When</th>
                          <th>Event</th>
                          <th>Input</th>
                          <th>Details</th>
                        </tr>
                      </thead>
                      <tbody>
                        {events.slice(0, 100).map((e) => (
                          <tr key={e.id}>
                            <td>{new Date(e.time).toLocaleString()}</td>
                            <td>{e.type.replaceAll("_", " ")}</td>
                            <td>{e.source ?? "-"}</td>
                            <td>
                              {e.step !== undefined
                                ? `Step ${e.step + 1} · `
                                : ""}
                              {Object.entries(e.details ?? {})
                                .map(([k, v]) => `${k}: ${String(v)}`)
                                .join(" · ")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="empty-state">
                    <Activity size={30} />
                    <h3>Your kitchen story starts here.</h3>
                    <p>Start cooking a recipe to record your first session.</p>
                  </div>
                )}
              </section>
            </div>
          )}
        </main>
        <footer className="footer">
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
          <span>MISE EN PALM </span>
        </footer>
      </div>
      {selected && (
        <Modal
          title={selected.title}
          onClose={() => setSelected(null)}
          wide
          page
        >
          <div className="recipe-detail">
            <div className="recipe-overview-hero">
              <RecipePhotos key={selected.id} recipe={selected} />
              <div className="detail-intro">
                <span className="recipe-category">{selected.category}</span>
                <h1>{selected.title}</h1>
                <p>{selected.description}</p>
                <div className="detail-meta">
                  <span>
                    <Clock size={17} />
                    {selected.minutes} minutes
                  </span>
                  <span>
                    <Users size={17} />
                    {servings} servings
                  </span>
                  <span>
                    <Hand size={17} />
                    Hands-free ready
                  </span>
                </div>
                <a className="discussion-jump" href="#recipe-discussion">
                  See likes and comments
                </a>
                <div className="detail-actions">
                  <button
                    className="btn secondary"
                    onClick={() => {
                      setShareSource(selected.id);
                      setSelected(null);
                      setShowShared(true);
                    }}
                  >
                    Share recipe
                  </button>
                  <button
                    className="btn primary"
                    onClick={() => {
                      setCooking(selected);
                      setSelected(null);
                    }}
                  >
                    <ChefHat size={19} /> Let’s cook <ArrowRight size={17} />
                  </button>
                  <button
                    className="btn secondary"
                    onClick={() => {
                      setEditor(selected);
                      setSelected(null);
                    }}
                  >
                    <Pencil size={16} /> Edit
                  </button>
                  <div className="recipe-downloads">
                    <button
                      className="btn secondary recipe-download"
                      disabled={documentBusy}
                      onClick={() => void exportDocument([selected], "docx")}
                    >
                      <Download size={16} /> Download Word
                    </button>
                    <button
                      className="btn secondary recipe-download"
                      disabled={documentBusy}
                      onClick={() => void exportDocument([selected], "pdf")}
                    >
                      <Download size={16} /> Download PDF
                    </button>
                  </div>
                </div>
              </div>
            </div>
            <div className="detail-columns">
              <section>
                <div className="section-title">
                  <h2>Ingredients</h2>
                  <div className="servings-control">
                    <button
                      aria-label="Fewer servings"
                      disabled={servings <= 1}
                      onClick={() => setServings((s) => s - 1)}
                    >
                      <Minus size={14} />
                    </button>
                    <span>{servings}</span>
                    <button
                      aria-label="More servings"
                      disabled={servings >= 100}
                      onClick={() => setServings((s) => s + 1)}
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                </div>
                <ul className="ingredient-list">
                  {selected.ingredients.map((i, n) => (
                    <li key={n}>
                      <span>{i.name}</span>
                      <strong>
                        {ingredientQuantity(i, servings / selected.servings)}
                      </strong>
                    </li>
                  ))}
                </ul>
              </section>
              <section>
                <h2>The simple steps</h2>
                <ol className="preview-steps">
                  {selected.steps.map((s, n) => (
                    <li key={n}>
                      <span>{n + 1}</span>
                      <p>
                        {s.section && (
                          <small className="recipe-section-label">
                            {s.section}
                          </small>
                        )}
                        {s.text}
                        {s.minutes && (
                          <small>
                            <Clock size={12} /> {s.minutes} min
                          </small>
                        )}
                      </p>
                    </li>
                  ))}
                </ol>
              </section>
            </div>
            <OwnRecipeDiscussion
              key={selected.id}
              recipeId={selected.id}
              onShare={() => {
                setShareSource(selected.id);
                setSelected(null);
                setShowShared(true);
              }}
            />
          </div>
        </Modal>
      )}
      <input
        className="hidden"
        ref={wordImportRef}
        type="file"
        accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void importWord(file);
          e.target.value = "";
        }}
      />
      {importDrafts && !editor && (
        <Modal
          title="Review imported recipes"
          onClose={() => {
            if (
              !importDrafts.length ||
              window.confirm(
                "Discard these imported recipes? Nothing has been saved yet.",
              )
            )
              setImportDrafts(null);
          }}
          wide
        >
          <div className="word-import-review">
            <p>
              {importDrafts.length
                ? "Check these recipes before adding them. Existing recipes will stay unchanged. Each recipe will be saved as a new copy."
                : "Your imported recipes have been saved."}
            </p>
            {importDrafts.map((recipe) => (
              <section key={recipe.id}>
                <h3>{recipe.title}</h3>
                <p>
                  {recipe.servings} servings · {recipe.minutes} minutes ·{" "}
                  {recipe.ingredients.length} ingredients ·{" "}
                  {recipe.steps.length} steps
                </p>
                <button
                  className="btn secondary"
                  onClick={() => setEditor(recipe)}
                >
                  Review and edit recipe
                </button>
              </section>
            ))}
            {importDrafts.length > 0 && (
              <button
                className="btn primary"
                onClick={() => {
                  setRecipes((current) => [...importDrafts, ...current]);
                  setImportDrafts(null);
                  noticeFn("Imported recipes added. Saving to your account.");
                }}
              >
                Add all to My recipes
              </button>
            )}
            {!importDrafts.length && (
              <button
                className="btn secondary"
                onClick={() => setImportDrafts(null)}
              >
                Done
              </button>
            )}
          </div>
        </Modal>
      )}
      {showShared && (
        <SharedLibrary
          initialSource={shareSource}
          recipes={recipes}
          onClose={() => setShowShared(false)}
          onAdd={(recipe) => setRecipes((current) => [...current, recipe])}
        />
      )}
      {editor && (
        <RecipeEditor
          recipe={editor === "new" ? undefined : editor}
          imported={
            editor !== "new" &&
            !!importDrafts?.some((draft) => draft.id === editor.id)
          }
          onClose={() => setEditor(null)}
          onSave={saveRecipe}
        />
      )}
      {showSettings && (
        <Modal title="Cooking settings" onClose={() => setShowSettings(false)}>
          <div className="settings-panel">
            <p>Make hands-free cooking feel right for you.</p>
            <label className="range-label">
              Gesture hold time{" "}
              <strong>{(settings.dwell / 1000).toFixed(1)} seconds</strong>
              <input
                type="range"
                min="400"
                max="2000"
                step="100"
                value={settings.dwell}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, dwell: Number(e.target.value) }))
                }
              />
              <small>A longer hold can help prevent accidental commands.</small>
            </label>
            <label className="range-label">
              Time between gestures{" "}
              <strong>{(settings.cooldown / 1000).toFixed(1)} seconds</strong>
              <input
                type="range"
                min="500"
                max="3000"
                step="100"
                value={settings.cooldown}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    cooldown: Number(e.target.value),
                  }))
                }
              />
            </label>
            <label className="range-label">
              Recognition confidence{" "}
              <strong>{Math.round(settings.confidence * 100)}%</strong>
              <input
                type="range"
                min="0.5"
                max="0.95"
                step="0.05"
                value={settings.confidence}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    confidence: Number(e.target.value),
                  }))
                }
              />
            </label>
            <label className="toggle-row">
              <span>
                Read each cooking step aloud
                <small>Also available with “repeat” or the read button.</small>
              </span>
              <input
                type="checkbox"
                checked={settings.readSteps}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, readSteps: e.target.checked }))
                }
              />
            </label>
            <label className="toggle-row">
              <span>
                Keep a research log
                <small>
                  Commands, timing, conditions and your notes. No video or audio
                  recordings.
                </small>
              </span>
              <input
                type="checkbox"
                checked={settings.logging}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, logging: e.target.checked }))
                }
              />
            </label>
            <div className="backup-actions">
              <h3>Recipe documents</h3>
              <p>
                Download readable recipes as Word or PDF. Import a Word document
                downloaded from this app to review and restore its recipe
                fields.
              </p>
              <button
                className="btn secondary"
                disabled={documentBusy || !recipes.length}
                onClick={() => void exportDocument(recipes, "docx")}
              >
                <Download size={16} /> Download recipes as Word
              </button>
              <button
                className="btn secondary"
                disabled={documentBusy || !recipes.length}
                onClick={() => void exportDocument(recipes, "pdf")}
              >
                <Download size={16} /> Download recipes as PDF
              </button>
              <button
                className="btn secondary"
                disabled={documentBusy}
                onClick={() => wordImportRef.current?.click()}
              >
                <Upload size={16} /> Import Word recipes
              </button>
              <details>
                <summary>Earlier recipe backups</summary>
                <p>
                  Recipes are saved to your account. Export a backup to keep a
                  separate copy.
                </p>
                <button className="btn secondary" onClick={exportRecipes}>
                  <Download size={16} /> Export JSON backup
                </button>
                <button
                  className="btn secondary"
                  onClick={() => importRef.current?.click()}
                >
                  <Upload size={16} /> Import JSON backup
                </button>
                <button
                  className="btn secondary"
                  onClick={() => {
                    const legacy = readStorage<unknown>("mep.recipes", null);
                    if (!validateRecipes(legacy)) {
                      noticeFn(
                        "No valid recipes from the previous browser-only version were found.",
                      );
                      return;
                    }
                    if (
                      !window.confirm(
                        `Import recipes stored in this browser into ${user.username}'s account? Matching recipe IDs will be replaced.`,
                      )
                    )
                      return;
                    setRecipes((current) => {
                      const imported = new Map(legacy.map((r) => [r.id, r]));
                      return [
                        ...legacy,
                        ...current.filter((r) => !imported.has(r.id)),
                      ];
                    });
                    noticeFn("Browser recipes imported into your account.");
                  }}
                >
                  Import previous browser recipes
                </button>
                <input
                  className="hidden"
                  ref={importRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void importRecipes(f);
                    e.target.value = "";
                  }}
                />
              </details>
            </div>
            <p className="privacy-note">
              <Hand size={18} /> Camera frames stay on this device. Browser
              voice recognition may send audio to its speech provider.
            </p>
          </div>
        </Modal>
      )}
      {planDay && (
        <Modal title="What sounds good?" onClose={() => setPlanDay(null)}>
          <p className="muted-text">
            Choose a recipe for{" "}
            {new Date(planDay + "T12:00:00").toLocaleDateString("en-US", {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
            .
          </p>
          <div className="plan-picker">
            {recipes.map((r) => (
              <button
                key={r.id}
                onClick={() => {
                  setPlan((p) => ({
                    ...p,
                    [planDay]: [...(p[planDay] ?? []), r.id],
                  }));
                  setPlanDay(null);
                  noticeFn("Recipe added to your meal plan.");
                }}
              >
                <img src={r.image} alt="" />
                <span>
                  <strong>{r.title}</strong>
                  <small>
                    {r.minutes} minutes · {r.servings} servings
                  </small>
                </span>
                <Plus size={19} />
              </button>
            ))}
          </div>
        </Modal>
      )}
      {notice && (
        <div className="toast" role="status">
          {notice}
          <button
            aria-label="Dismiss notification"
            onClick={() => setNotice("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
